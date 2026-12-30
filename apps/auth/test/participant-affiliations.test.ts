import { describe, expect, test, vi } from 'vitest'

vi.mock('@klicker-uzh/prisma', () => ({ prisma: {} }))
vi.mock('@/lib/util', () => ({ sendTeamsNotifications: vi.fn() }))

const { createParticipantAffiliations } = await import('../src/lib/helpers')

function fakeTx(linked: { participantId: string; ssoType: string } | null) {
  return {
    participantAccount: {
      findUnique: vi.fn().mockResolvedValue(linked),
      upsert: vi.fn().mockResolvedValue({}),
    },
  }
}

describe('createParticipantAffiliations', () => {
  test('skips an affiliation already linked to another participant', async () => {
    const tx = fakeTx({ participantId: 'other', ssoType: 'uzh' })

    const result = await createParticipantAffiliations(
      tx as never,
      'self',
      ['123@uzh.ch'],
      ['student@uzh.ch']
    )

    expect(tx.participantAccount.upsert).not.toHaveBeenCalled()
    expect(result).toEqual([])
  })

  test('skips an affiliation the participant holds under another ssoType', async () => {
    const tx = fakeTx({ participantId: 'self', ssoType: 'legacy' })

    await createParticipantAffiliations(tx as never, 'self', ['123@uzh.ch'])

    expect(tx.participantAccount.upsert).not.toHaveBeenCalled()
  })

  test('upserts a new or already owned affiliation', async () => {
    for (const linked of [null, { participantId: 'self', ssoType: 'uzh' }]) {
      const tx = fakeTx(linked)

      const result = await createParticipantAffiliations(
        tx as never,
        'self',
        ['123@uzh.ch'],
        ['Student@UZH.ch']
      )

      expect(tx.participantAccount.upsert).toHaveBeenCalledOnce()
      expect(
        tx.participantAccount.upsert.mock.calls[0]?.[0].create
      ).toMatchObject({ ssoType: 'uzh', ssoId: '123@uzh.ch' })
      expect(result).toEqual(['123@uzh.ch'])
    }
  })
})
