import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gql } from '@apollo/client/core/index.js'
import { createManageApolloCache } from '../src/lib/apolloCache.ts'

test('one KB has independent bindings and availability in different chatbots', () => {
  const cache = createManageApolloCache()
  const query = gql`
    query ChatbotBindings {
      getChatbotsInfo {
        id
        enabledKnowledgeBases {
          id
          bindingId
          available
        }
        knowledgeBaseOptions {
          id
          available
        }
      }
    }
  `
  const data = {
    getChatbotsInfo: ['one', 'two'].map((id) => ({
      __typename: 'Chatbot',
      id,
      enabledKnowledgeBases: [
        {
          __typename: 'ChatbotKnowledgeBaseSummary',
          id: 'same-kb',
          bindingId: `binding-${id}`,
          available: id === 'one',
        },
      ],
      knowledgeBaseOptions: [
        {
          __typename: 'ChatbotKnowledgeBasePickerOption',
          id: 'same-kb',
          available: id === 'one',
        },
      ],
    })),
  }

  cache.writeQuery({ query, data })
  assert.deepEqual(cache.readQuery({ query }), data)
})
