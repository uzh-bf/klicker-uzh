//
//  ViewController.swift
//  App
//
//  Copyright (C) 2026 Department of Finance, University of Zurich.
//  Licensed under the GNU Affero General Public License v3.0.
//  See the repository LICENSE.md for the full license text.
//

import Capacitor

class ControlViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ControlAuthPlugin())
    }
}
