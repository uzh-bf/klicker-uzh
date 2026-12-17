//
//  ControlAuthPlugin.swift
//  App
//
//  Copyright (C) 2026 Department of Finance, University of Zurich.
//  Licensed under the GNU Affero General Public License v3.0.
//  See the repository LICENSE.md for the full license text.
//

import AuthenticationServices
import Capacitor
import UIKit

@objc(ControlAuthPlugin)
final class ControlAuthPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    let identifier = "ControlAuthPlugin"
    let jsName = "ControlAuth"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "authenticate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "isNewInstallation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "markInstalled", returnType: CAPPluginReturnPromise),
    ]

    private static let callbackScheme = "ch.uzh.klicker.control"
    private static let callbackPath = "/auth/callback"
    private static let defaultAuthOrigin = "https://auth.klicker.uzh.ch"

    private struct AuthOrigin {
        let host: String
        let port: Int
    }

    private enum MarkerError: Error {
        case unavailable
    }

    private var session: ASWebAuthenticationSession?
    private var pendingCall: CAPPluginCall?
    private var presentationWindow: UIWindow?
    private var activeAttemptID: UUID?

    @objc func authenticate(_ call: CAPPluginCall) {
        performOnMain {
            guard self.pendingCall == nil, self.session == nil else {
                self.reject(call, code: "AUTH_FAILED")
                return
            }

            guard let rawURL = call.getString("url"),
                  let trustedOrigin = self.configuredAuthOrigin(),
                  let authenticationURL = self.validatedAuthenticationURL(rawURL, origin: trustedOrigin),
                  let window = self.bridge?.viewController?.view.window,
                  window.windowScene != nil,
                  !window.isHidden else {
                self.reject(call, code: "AUTH_FAILED")
                return
            }

            let attemptID = UUID()
            let session = ASWebAuthenticationSession(
                url: authenticationURL,
                callbackURLScheme: Self.callbackScheme
            ) { [weak self] callbackURL, error in
                self?.completeAuthentication(
                    attemptID: attemptID,
                    callbackURL: callbackURL,
                    error: error
                )
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = true

            self.pendingCall = call
            self.session = session
            self.presentationWindow = window
            self.activeAttemptID = attemptID

            guard session.start() else {
                if self.activeAttemptID == attemptID {
                    self.pendingCall = nil
                    self.session = nil
                    self.presentationWindow = nil
                    self.activeAttemptID = nil
                    self.reject(call, code: "AUTH_FAILED")
                }
                return
            }
        }
    }

    @objc func cancel(_ call: CAPPluginCall) {
        performOnMain {
            let pendingCall = self.pendingCall
            let session = self.session
            self.pendingCall = nil
            self.session = nil
            self.presentationWindow = nil
            self.activeAttemptID = nil

            if let pendingCall {
                self.reject(pendingCall, code: "AUTH_CANCELLED")
            }
            session?.cancel()
            call.resolve()
        }
    }

    @objc func isNewInstallation(_ call: CAPPluginCall) {
        performOnMain {
            do {
                let markerURL = try self.markerURL()
                let isNew = !FileManager.default.fileExists(atPath: markerURL.path)
                call.resolve(["isNew": isNew])
            } catch {
                self.reject(call, code: "AUTH_FAILED")
            }
        }
    }

    @objc func markInstalled(_ call: CAPPluginCall) {
        performOnMain {
            do {
                let markerURL = try self.markerURL()
                if !FileManager.default.fileExists(atPath: markerURL.path) {
                    guard FileManager.default.createFile(
                        atPath: markerURL.path,
                        contents: Data(),
                        attributes: nil
                    ) else {
                        throw MarkerError.unavailable
                    }
                }
                try self.excludeFromBackup(markerURL.deletingLastPathComponent())
                try self.excludeFromBackup(markerURL)
                call.resolve()
            } catch {
                self.reject(call, code: "AUTH_FAILED")
            }
        }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        let currentAnchor = { [weak self] in
            self?.presentationWindow ?? self?.bridge?.viewController?.view.window
        }
        let window = Thread.isMainThread
            ? currentAnchor()
            : DispatchQueue.main.sync(execute: currentAnchor)
        return window ?? ASPresentationAnchor(frame: .zero)
    }

    private func completeAuthentication(attemptID: UUID, callbackURL: URL?, error: Error?) {
        guard Thread.isMainThread else {
            DispatchQueue.main.async { [weak self] in
                self?.completeAuthentication(
                    attemptID: attemptID,
                    callbackURL: callbackURL,
                    error: error
                )
            }
            return
        }

        guard activeAttemptID == attemptID else { return }

        let pendingCall = self.pendingCall
        self.pendingCall = nil
        self.session = nil
        self.presentationWindow = nil
        self.activeAttemptID = nil

        guard let pendingCall else { return }

        if let error {
            if let authenticationError = error as? ASWebAuthenticationSessionError,
               authenticationError.code == .canceledLogin {
                reject(pendingCall, code: "AUTH_CANCELLED")
            } else {
                reject(pendingCall, code: "AUTH_FAILED")
            }
            return
        }

        guard let callbackURL, validatedCallbackURL(callbackURL) != nil else {
            reject(pendingCall, code: "AUTH_FAILED")
            return
        }

        pendingCall.resolve(["url": callbackURL.absoluteString])
    }

    private func configuredAuthOrigin() -> AuthOrigin? {
        let configured = getConfig().getString("authOrigin") ?? Self.defaultAuthOrigin
        guard let components = URLComponents(string: configured),
              components.scheme?.lowercased() == "https",
              components.user == nil,
              components.password == nil,
              components.query == nil,
              components.fragment == nil,
              components.percentEncodedPath.isEmpty || components.percentEncodedPath == "/",
              let host = components.host?.lowercased(),
              !host.isEmpty,
              !host.contains("*") else {
            return nil
        }

#if !DEBUG
        guard host != "localhost", !host.hasSuffix(".localhost") else { return nil }
#endif

        let port = components.port ?? 443
        guard (1...65535).contains(port) else { return nil }
        return AuthOrigin(host: host, port: port)
    }

    private func validatedAuthenticationURL(_ rawURL: String, origin: AuthOrigin) -> URL? {
        guard let url = URL(string: rawURL),
              let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
              components.scheme?.lowercased() == "https",
              components.host?.lowercased() == origin.host,
              (components.port ?? 443) == origin.port,
              components.user == nil,
              components.password == nil,
              components.fragment == nil,
              components.percentEncodedPath == "/native/complete" else {
            return nil
        }
        return url
    }

    private func validatedCallbackURL(_ url: URL) -> URL? {
        guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
              components.scheme?.lowercased() == Self.callbackScheme,
              components.host == nil || components.host?.isEmpty == true,
              components.user == nil,
              components.password == nil,
              components.port == nil,
              components.percentEncodedPath == Self.callbackPath,
              components.fragment == nil,
              let queryItems = components.queryItems else {
            return nil
        }

        let codes = queryItems.filter { $0.name == "code" }
        let states = queryItems.filter { $0.name == "state" }
        guard codes.count == 1,
              states.count == 1,
              let code = codes[0].value, !code.isEmpty,
              let state = states[0].value, !state.isEmpty else {
            return nil
        }
        return url
    }

    private func markerURL() throws -> URL {
        let applicationSupport = try FileManager.default.url(
            for: .applicationSupportDirectory,
            in: .userDomainMask,
            appropriateFor: nil,
            create: true
        )
        let markerDirectory = applicationSupport.appendingPathComponent("ControlAuth", isDirectory: true)
        try FileManager.default.createDirectory(
            at: markerDirectory,
            withIntermediateDirectories: true,
            attributes: nil
        )
        return markerDirectory.appendingPathComponent("installed", isDirectory: false)
    }

    private func excludeFromBackup(_ url: URL) throws {
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        var mutableURL = url
        try mutableURL.setResourceValues(values)
    }

    private func performOnMain(_ work: @escaping () -> Void) {
        if Thread.isMainThread {
            work()
        } else {
            DispatchQueue.main.async(execute: work)
        }
    }

    private func reject(_ call: CAPPluginCall, code: String) {
        switch code {
        case "AUTH_CANCELLED":
            call.reject("Authentication was cancelled", "AUTH_CANCELLED")
        default:
            call.reject("Authentication failed", "AUTH_FAILED")
        }
    }
}
