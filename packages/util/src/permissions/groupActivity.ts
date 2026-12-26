/**
 * Derived permission recomputation for Group Activities in KlickerUZH:
 * - recomputeGroupActivityPermissions: dispatches to user/object variant.
 * - recomputeGroupActivityPermissionsUser: recompute derived permissions for a specific user.
 * - recomputeGroupActivityPermissionsObject: recompute derived permissions for all users.
 */

import * as DB from '@klicker-uzh/prisma/client'
import type { PrismaTransactionClient } from '../types.js'
import { updateAccessRequestInstancesBatch } from './accessRequest.js'
import {
  propagateActivityToElements,
  propagateActivityToElementsUser,
} from './util.js'

async function recomputeGroupActivityPermissionsSetBased(
  { ids, userIds }: { ids: string[]; userIds?: string[] },
  prisma: PrismaTransactionClient
) {
  await prisma.$executeRaw(
    DB.Prisma.sql`
      WITH target_scope AS (
        SELECT unnest(${userIds ?? [null]}::uuid[]) AS "userId"
      ),
      target_activity AS (
        SELECT
          activity."id",
          activity."ownerId",
          activity."isDeleted",
          activity."courseId"
        FROM "GroupActivity" activity
        WHERE activity."id" = ANY(${ids}::uuid[])
      ),
      expanded_group_users AS (
        SELECT
          permission."id" AS "permissionId",
          group_data."ownerId" AS "userId"
        FROM "Permission" permission
        INNER JOIN "UserGroup" group_data
          ON group_data."id" = permission."userGroupId"
        WHERE permission."groupActivityId" = ANY(${ids}::uuid[])
          AND permission."userId" IS NULL

        UNION

        SELECT
          permission."id" AS "permissionId",
          members."A" AS "userId"
        FROM "Permission" permission
        INNER JOIN "_UserGroupMembers" members
          ON members."B" = permission."userGroupId"
        WHERE permission."groupActivityId" = ANY(${ids}::uuid[])
          AND permission."userId" IS NULL

        UNION

        SELECT
          permission."id" AS "permissionId",
          admins."A" AS "userId"
        FROM "Permission" permission
        INNER JOIN "_UserGroupAdmins" admins
          ON admins."B" = permission."userGroupId"
        WHERE permission."groupActivityId" = ANY(${ids}::uuid[])
          AND permission."userId" IS NULL
      ),
      expanded_permissions AS (
        SELECT
          permission."id" AS "permissionId",
          permission."permissionLevel",
          permission."propagation",
          permission."userId",
          permission."groupActivityId" AS "objectId"
        FROM "Permission" permission
        CROSS JOIN target_scope
        WHERE permission."groupActivityId" = ANY(${ids}::uuid[])
          AND permission."userId" IS NOT NULL
          AND (
            target_scope."userId" IS NULL
            OR permission."userId" = target_scope."userId"
          )

        UNION ALL

        SELECT
          permission."id" AS "permissionId",
          permission."permissionLevel",
          permission."propagation",
          expanded_group_users."userId",
          permission."groupActivityId" AS "objectId"
        FROM expanded_group_users
        INNER JOIN "Permission" permission
          ON permission."id" = expanded_group_users."permissionId"
        CROSS JOIN target_scope
        WHERE target_scope."userId" IS NULL
          OR expanded_group_users."userId" = target_scope."userId"
      ),
      direct_candidates AS (
        SELECT
          expanded_permissions."objectId",
          expanded_permissions."userId",
          expanded_permissions."permissionLevel",
          expanded_permissions."permissionId" AS "directPermissionId",
          false AS "derived",
          'DIRECT'::text AS "sourceType",
          expanded_permissions."propagation"
        FROM expanded_permissions
        INNER JOIN target_activity
          ON target_activity."id" = expanded_permissions."objectId"
        WHERE NOT target_activity."isDeleted"
      ),
      course_candidates AS (
        SELECT
          target_activity."id" AS "objectId",
          course_permission."userId",
          CASE course_permission."permissionLevel"
            WHEN 'OWNER' THEN 'ADMIN'::"PermissionLevel"
            WHEN 'ADMIN' THEN 'ADMIN'::"PermissionLevel"
            WHEN 'WRITE' THEN
              CASE
                WHEN direct_permission."propagation"
                THEN 'WRITE'::"PermissionLevel"
                ELSE 'EXECUTE'::"PermissionLevel"
              END
            WHEN 'EXECUTE' THEN 'EXECUTE'::"PermissionLevel"
            WHEN 'READ' THEN 'READ'::"PermissionLevel"
          END AS "permissionLevel",
          course_permission."directPermissionId",
          true AS "derived",
          'COURSE'::text AS "sourceType",
          false AS "propagation"
        FROM target_activity
        INNER JOIN "DerivedPermission" course_permission
          ON course_permission."courseId" = target_activity."courseId"
        LEFT JOIN "Permission" direct_permission
          ON direct_permission."id" = course_permission."directPermissionId"
        CROSS JOIN target_scope
        WHERE (
            target_scope."userId" IS NULL
            OR course_permission."userId" = target_scope."userId"
          )
          AND (
            course_permission."permissionLevel" = 'OWNER'
            OR direct_permission."id" IS NOT NULL
          )
      ),
      candidates AS (
        SELECT
          target_activity."id" AS "objectId",
          target_activity."ownerId" AS "userId",
          'OWNER'::"PermissionLevel" AS "permissionLevel",
          NULL::integer AS "directPermissionId",
          false AS "derived",
          'OWNER'::text AS "sourceType",
          false AS "propagation"
        FROM target_activity
        CROSS JOIN target_scope
        WHERE NOT target_activity."isDeleted"
          AND (
            target_scope."userId" IS NULL
            OR target_activity."ownerId" = target_scope."userId"
          )

        UNION ALL

        SELECT * FROM direct_candidates

        UNION ALL

        SELECT * FROM course_candidates
      ),
      -- DISTINCT ON keeps the row estimate realistic; a "rank = 1" filter is
      -- estimated at one row and leads to quadratic joins for large batches
      desired_permissions AS (
        SELECT DISTINCT ON (candidates."objectId", candidates."userId")
          candidates."objectId",
          candidates."userId",
          candidates."permissionLevel",
          candidates."directPermissionId",
          candidates."derived"
        FROM candidates
        ORDER BY
          candidates."objectId",
          candidates."userId",
          CASE candidates."permissionLevel"
            WHEN 'OWNER' THEN 5
            WHEN 'ADMIN' THEN 4
            WHEN 'WRITE' THEN 3
            WHEN 'EXECUTE' THEN 2
            WHEN 'READ' THEN 1
          END DESC,
          CASE candidates."sourceType"
            WHEN 'OWNER' THEN 0
            WHEN 'DIRECT' THEN 1
            ELSE 2
          END,
          candidates."propagation" DESC,
          CASE
            WHEN candidates."sourceType" = 'DIRECT'
            THEN candidates."directPermissionId"
          END DESC
      ),
      deleted_permissions AS (
        DELETE FROM "DerivedPermission" derived_permission
        USING target_activity, target_scope
        WHERE derived_permission."groupActivityId" = target_activity."id"
          AND (
            target_scope."userId" IS NULL
            OR derived_permission."userId" = target_scope."userId"
          )
          -- NOT IN always uses a hash lookup, while NOT EXISTS can become a
          -- quadratic join; neither selected column can be NULL
          AND (derived_permission."groupActivityId", derived_permission."userId") NOT IN (
            SELECT desired_permissions."objectId", desired_permissions."userId"
            FROM desired_permissions
          )
      )
      INSERT INTO "DerivedPermission" (
        "permissionLevel",
        "directPermissionId",
        "derived",
        "userId",
        "groupActivityId",
        "createdAt",
        "updatedAt"
      )
      SELECT
        desired_permissions."permissionLevel",
        desired_permissions."directPermissionId",
        desired_permissions."derived",
        desired_permissions."userId",
        desired_permissions."objectId",
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      FROM desired_permissions
      ON CONFLICT ("groupActivityId", "userId")
      DO UPDATE SET
        "permissionLevel" = EXCLUDED."permissionLevel",
        "directPermissionId" = EXCLUDED."directPermissionId",
        "derived" = EXCLUDED."derived",
        "updatedAt" = CURRENT_TIMESTAMP
      WHERE
        "DerivedPermission"."permissionLevel" IS DISTINCT FROM EXCLUDED."permissionLevel"
        OR "DerivedPermission"."directPermissionId" IS DISTINCT FROM EXCLUDED."directPermissionId"
        OR "DerivedPermission"."derived" IS DISTINCT FROM EXCLUDED."derived"
    `
  )
}

/**
 * Recomputes the derived permissions of many group activities with one statement.
 *
 * @param params.ids - IDs of the objects to recompute
 * @param params.userIds - Optional user IDs to limit the recomputation to specific users
 * @param params.updateAccessRequests - Flag to update access requests for the objects
 * @param prisma - Prisma transaction client for database operations
 */
export async function recomputeGroupActivityPermissionsBatch(
  {
    ids,
    userIds,
    updateAccessRequests,
  }: { ids: string[]; userIds?: string[]; updateAccessRequests: boolean },
  prisma: PrismaTransactionClient
) {
  if (ids.length === 0) {
    return
  }

  await recomputeGroupActivityPermissionsSetBased({ ids, userIds }, prisma)

  if (updateAccessRequests) {
    await updateAccessRequestInstancesBatch(
      {
        objectKey: 'groupActivityId',
        ids,
        userIds,
        findSoftDeletedIds: (requestedIds) =>
          prisma.groupActivity.findMany({
            where: { id: { in: requestedIds }, isDeleted: true },
            select: { id: true },
          }),
      },
      prisma
    )
  }
}

// #region
/**
 * Dispatch function for the recomputation of derived permissions for group activities.
 *
 * Based on the provided parameters, this function delegates to either user-specific
 * or object-wide permission recomputation for group activities.
 *
 * @param params - Object containing group activity ID and optional user ID
 * @param params.id - ID of the group activity
 * @param params.userIds - Optional user IDs to limit recomputation to specific users
 * @param params.updateAccessRequests - Flag to update access requests for the object
 * @param prisma - Prisma transaction client for database operations
 */
export async function recomputeGroupActivityPermissions(
  {
    id,
    userIds,
    updateAccessRequests,
  }: {
    id: string
    userIds?: string[]
    updateAccessRequests: boolean
  },
  prisma: PrismaTransactionClient
) {
  // if users are defined, only recompute derived permissions for them
  if (userIds) {
    return await recomputeGroupActivityPermissionsUser(
      { id, userIds, updateAccessRequests },
      prisma
    )
  }

  // if the permission of a user group was modified or anything else, all derived permissions for the object need to be recomputed
  return await recomputeGroupActivityPermissionsObject(
    { id, updateAccessRequests },
    prisma
  )
}

/**
 * Recomputes derived permissions for specific users on a group activity.
 *
 * The set-based recomputation updates or removes only the selected users' rows,
 * choosing the highest permission from these sources:
 * - direct permission granted to the individual user
 * - direct permission granted to a user group the user is part of
 * - ownership of the group activity
 * - any derived permission granted to the individual user on a course that
 *   includes the considered group activity:
 *   READ maps to READ, non-propagating WRITE maps to EXECUTE, propagating
 *   WRITE maps to WRITE, EXECUTE maps to EXECUTE, and ADMIN/OWNER map to ADMIN.
 *
 * Additionally, a recomputation of the derived permissions on all elements
 * used in the activity is triggered.
 *
 * @param params - Object containing group activity ID and user ID
 * @param params.id - ID of the group activity
 * @param params.userIds - IDs of the users to recompute permissions for
 * @param params.updateAccessRequests - Flag to update access requests for the object
 * @param prisma - Prisma transaction client for database operations
 */
export async function recomputeGroupActivityPermissionsUser(
  {
    id,
    userIds,
    updateAccessRequests,
  }: { id: string; userIds: string[]; updateAccessRequests: boolean },
  prisma: PrismaTransactionClient
) {
  const groupActivity = await prisma.groupActivity.findUnique({
    where: { id },
    select: { stacks: { select: { elements: true } } },
  })

  if (!groupActivity) {
    return
  }

  await recomputeGroupActivityPermissionsBatch(
    { ids: [id], userIds, updateAccessRequests },
    prisma
  )
  await propagateActivityToElementsUser(
    { stacks: groupActivity.stacks, userIds, updateAccessRequests },
    prisma
  )
}

/**
 * Recomputes derived permissions for all users on a group activity.
 *
 * The set-based recomputation converges all rows for the group activity, choosing
 * the highest permission per user from these sources:
 * - direct permissions granted to users
 * - direct permissions granted to user groups
 * - ownership of the group activity
 * - derived permissions granted to users on a course that includes the considered
 *   group activity, according to the same rules as the user-specific
 *   recomputation above.
 *
 * Additionally, a recomputation of the derived permissions on all elements
 * used in the activity is triggered.
 *
 * @param params - Object containing group activity ID
 * @param params.id - ID of the group activity
 * @param params.updateAccessRequests - Flag to update access requests for the object
 * @param prisma - Prisma transaction client for database operations
 */
export async function recomputeGroupActivityPermissionsObject(
  { id, updateAccessRequests }: { id: string; updateAccessRequests: boolean },
  prisma: PrismaTransactionClient
) {
  const groupActivity = await prisma.groupActivity.findUnique({
    where: { id },
    select: { stacks: { select: { elements: true } } },
  })

  if (!groupActivity) {
    console.error(
      `Group activity with id ${id} or corresponding owner not found`
    )
    return
  }

  await recomputeGroupActivityPermissionsBatch(
    { ids: [id], updateAccessRequests },
    prisma
  )
  await propagateActivityToElements(
    { stacks: groupActivity.stacks, updateAccessRequests },
    prisma
  )
}
