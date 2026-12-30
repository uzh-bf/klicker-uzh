import { ApolloLink, Observable } from '@apollo/client/core/index.js'
import { getOperationAST } from 'graphql'

// A poll waits for the previous read to settle. Give each HTTP attempt a
// deadline so a hung read cannot freeze the lecturer's live count.
export const cockpitQueryTimeout = new ApolloLink((operation, forward) => {
  if (
    operation.operationName !== 'GetCockpitQuiz' ||
    getOperationAST(operation.query, operation.operationName)?.operation !==
      'query'
  ) {
    return forward(operation)
  }

  return new Observable((observer) => {
    const subscription = forward(operation).subscribe(observer)
    const timer = setTimeout(() => {
      observer.error(new Error('Cockpit query timed out'))
    }, 8_000)

    return () => {
      clearTimeout(timer)
      // HttpLink aborts the fetch on unsubscribe, including on navigation.
      subscription.unsubscribe()
    }
  })
})
