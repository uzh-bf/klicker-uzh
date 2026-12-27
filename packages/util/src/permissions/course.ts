/**
 * Derived permission recomputation for Courses in KlickerUZH:
 * - recomputeCoursePermissions: dispatches to user/object variant.
 * - recomputeCoursePermissionsUser: recompute derived permissions for a specific user.
 * - recomputeCoursePermissionsObject: recompute derived permissions for all users.
 */

import * as DB from '@klicker-uzh/prisma/client'
import type { PrismaTransactionClient } from '../types.js'
import { updateAccessRequestInstancesBatch } from './accessRequest.js'
import { recomputeElementPermissionsBatch } from './element.js'
import { recomputeGroupActivityPermissionsBatch } from './groupActivity.js'
import { recomputeLiveQuizPermissionsBatch } from './liveQuiz.js'
import { recomputeMicroLearningPermissionsBatch } from './microlearning.js'
import { recomputePracticeQuizPermissionsBatch } from './practiceQuiz.js'

async function recomputeCoursePermissionsSetBased(
  { ids, userIds }: { ids: string[]; userIds?: string[] },
  prisma: PrismaTransactionClient
) {
  await prisma.$executeRaw(
    DB.Prisma.sql`
      WITH target_scope AS (
        SELECT unnest(${userIds ?? [null]}::uuid[]) AS "userId"
      ),
      target_course AS (
        SELECT course."id", course."ownerId"
        FROM "Course" course
        WHERE course."id" = ANY(${ids}::uuid[])
      ),
      expanded_group_users AS (
        SELECT
          permission."id" AS "permissionId",
          group_data."ownerId" AS "userId"
        FROM "Permission" permission
        INNER JOIN "UserGroup" group_data
          ON group_data."id" = permission."userGroupId"
        WHERE permission."courseId" = ANY(${ids}::uuid[])
          AND permission."userId" IS NULL

        UNION

        SELECT
          permission."id" AS "permissionId",
          members."A" AS "userId"
        FROM "Permission" permission
        INNER JOIN "_UserGroupMembers" members
          ON members."B" = permission."userGroupId"
        WHERE permission."courseId" = ANY(${ids}::uuid[])
          AND permission."userId" IS NULL

        UNION

        SELECT
          permission."id" AS "permissionId",
          admins."A" AS "userId"
        FROM "Permission" permission
        INNER JOIN "_UserGroupAdmins" admins
          ON admins."B" = permission."userGroupId"
        WHERE permission."courseId" = ANY(${ids}::uuid[])
          AND permission."userId" IS NULL
      ),
      expanded_permissions AS (
        SELECT
          permission."id" AS "permissionId",
          permission."permissionLevel",
          permission."propagation",
          permission."userId",
          permission."courseId" AS "objectId"
        FROM "Permission" permission
        CROSS JOIN target_scope
        WHERE permission."courseId" = ANY(${ids}::uuid[])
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
          permission."courseId" AS "objectId"
        FROM expanded_group_users
        INNER JOIN "Permission" permission
          ON permission."id" = expanded_group_users."permissionId"
        CROSS JOIN target_scope
        WHERE target_scope."userId" IS NULL
          OR expanded_group_users."userId" = target_scope."userId"
      ),
      candidates AS (
        SELECT
          target_course."id" AS "objectId",
          target_course."ownerId" AS "userId",
          'OWNER'::"PermissionLevel" AS "permissionLevel",
          NULL::integer AS "directPermissionId",
          'OWNER'::text AS "sourceType",
          false AS "propagation"
        FROM target_course
        CROSS JOIN target_scope
        WHERE target_scope."userId" IS NULL
          OR target_course."ownerId" = target_scope."userId"

        UNION ALL

        SELECT
          expanded_permissions."objectId",
          expanded_permissions."userId",
          expanded_permissions."permissionLevel",
          expanded_permissions."permissionId" AS "directPermissionId",
          'DIRECT'::text AS "sourceType",
          expanded_permissions."propagation"
        FROM expanded_permissions
        INNER JOIN target_course
          ON target_course."id" = expanded_permissions."objectId"
      ),
      -- DISTINCT ON keeps the row estimate realistic; a "rank = 1" filter is
      -- estimated at one row and leads to quadratic joins for large batches
      desired_permissions AS (
        SELECT DISTINCT ON (candidates."objectId", candidates."userId")
          candidates."objectId",
          candidates."userId",
          candidates."permissionLevel",
          candidates."directPermissionId"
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
            ELSE 1
          END,
          candidates."propagation" DESC,
          candidates."directPermissionId" DESC NULLS LAST
      ),
      deleted_permissions AS (
        DELETE FROM "DerivedPermission" derived_permission
        USING target_course, target_scope
        WHERE derived_permission."courseId" = target_course."id"
          AND (
            target_scope."userId" IS NULL
            OR derived_permission."userId" = target_scope."userId"
          )
          -- NOT IN always uses a hash lookup, while NOT EXISTS can become a
          -- quadratic join; neither selected column can be NULL
          AND (derived_permission."courseId", derived_permission."userId") NOT IN (
            SELECT desired_permissions."objectId", desired_permissions."userId"
            FROM desired_permissions
          )
      )
      INSERT INTO "DerivedPermission" (
        "permissionLevel",
        "directPermissionId",
        "derived",
        "userId",
        "courseId",
        "createdAt",
        "updatedAt"
      )
      SELECT
        desired_permissions."permissionLevel",
        desired_permissions."directPermissionId",
        false,
        desired_permissions."userId",
        desired_permissions."objectId",
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      FROM desired_permissions
      ON CONFLICT ("courseId", "userId")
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
 * Recomputes the derived permissions of a course and of everything it contains.
 * Every hierarchy level is recomputed with one statement per object type, from
 * the course down to the answer collections, so that each level reads the
 * already updated permissions of its parents.
 *
 * @param params.id - ID of the course
 * @param params.userIds - Optional user IDs to limit the recomputation to specific users
 * @param params.updateAccessRequests - Flag to update access requests for the objects
 * @param prisma - Prisma transaction client for database operations
 * @returns whether the course exists
 */
async function recomputeCourseSubtreePermissions(
  {
    id,
    userIds,
    updateAccessRequests,
  }: { id: string; userIds?: string[]; updateAccessRequests: boolean },
  prisma: PrismaTransactionClient
) {
  const course = await prisma.course.findUnique({
    where: { id },
    select: {
      liveQuizzes: { select: { id: true } },
      practiceQuizzes: { select: { id: true } },
      microLearnings: { select: { id: true } },
      groupActivities: { select: { id: true } },
    },
  })

  if (!course) {
    return false
  }

  await recomputeCoursePermissionsSetBased({ ids: [id], userIds }, prisma)

  if (updateAccessRequests) {
    await updateAccessRequestInstancesBatch(
      { objectKey: 'courseId', ids: [id], userIds },
      prisma
    )
  }

  const scope = { userIds, updateAccessRequests }
  await recomputeLiveQuizPermissionsBatch(
    { ids: course.liveQuizzes.map((activity) => activity.id), ...scope },
    prisma
  )
  await recomputePracticeQuizPermissionsBatch(
    { ids: course.practiceQuizzes.map((activity) => activity.id), ...scope },
    prisma
  )
  await recomputeMicroLearningPermissionsBatch(
    { ids: course.microLearnings.map((activity) => activity.id), ...scope },
    prisma
  )
  await recomputeGroupActivityPermissionsBatch(
    { ids: course.groupActivities.map((activity) => activity.id), ...scope },
    prisma
  )

  const instances = await prisma.$queryRaw<{ elementId: number }[]>(
    DB.Prisma.sql`
      SELECT instance."elementId"
      FROM "LiveQuiz" activity
      INNER JOIN "ElementBlock" container ON container."liveQuizId" = activity."id"
      INNER JOIN "ElementInstance" instance
        ON instance."elementBlockId" = container."id"
      WHERE activity."courseId" = ${id}::uuid

      UNION

      SELECT instance."elementId"
      FROM "PracticeQuiz" activity
      INNER JOIN "ElementStack" container ON container."practiceQuizId" = activity."id"
      INNER JOIN "ElementInstance" instance
        ON instance."elementStackId" = container."id"
      WHERE activity."courseId" = ${id}::uuid

      UNION

      SELECT instance."elementId"
      FROM "MicroLearning" activity
      INNER JOIN "ElementStack" container ON container."microLearningId" = activity."id"
      INNER JOIN "ElementInstance" instance
        ON instance."elementStackId" = container."id"
      WHERE activity."courseId" = ${id}::uuid

      UNION

      SELECT instance."elementId"
      FROM "GroupActivity" activity
      INNER JOIN "ElementStack" container ON container."groupActivityId" = activity."id"
      INNER JOIN "ElementInstance" instance
        ON instance."elementStackId" = container."id"
      WHERE activity."courseId" = ${id}::uuid
    `
  )
  await recomputeElementPermissionsBatch(
    { ids: instances.map((instance) => instance.elementId), ...scope },
    prisma
  )

  return true
}

// #region
/**
 * Dispatch function for the recomputation of derived permissions for courses.
 *
 * Based on the provided parameters, this function delegates to either user-specific
 * or object-wide permission recomputation for courses.
 *
 * @param params - Object containing course ID and optional user ID
 * @param params.id - ID of the course
 * @param params.userIds - Optional user IDs to limit recomputation to specific users
 * @param params.updateAccessRequests - Flag to update access requests for the object
 * @param prisma - Prisma transaction client for database operations
 */
export async function recomputeCoursePermissions(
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
    return await recomputeCoursePermissionsUser(
      { id, userIds, updateAccessRequests },
      prisma
    )
  }

  // if the permission of a user group was modified or anything else, all derived permissions for the object need to be recomputed
  return await recomputeCoursePermissionsObject(
    { id, updateAccessRequests },
    prisma
  )
}

/**
 * Recomputes derived permissions for specific users on a course.
 *
 * The set-based recomputation updates or removes only the selected users' rows,
 * choosing the highest permission from these sources:
 * - direct permission granted to the individual user
 * - direct permission granted to a user group the user is part of
 * - ownership of the course
 *
 * Additionally, a recomputation of the derived permissions on all activities
 * contained in the course is triggered (recursively also affecting contained
 * elements and resources)
 *
 * @param params - Object containing course ID and user ID
 * @param params.id - ID of the course
 * @param params.userIds - IDs of the users to recompute permissions for
 * @param params.updateAccessRequests - Flag to update access requests for the object
 * @param prisma - Prisma transaction client for database operations
 */
export async function recomputeCoursePermissionsUser(
  {
    id,
    userIds,
    updateAccessRequests,
  }: { id: string; userIds: string[]; updateAccessRequests: boolean },
  prisma: PrismaTransactionClient
) {
  await recomputeCourseSubtreePermissions(
    { id, userIds, updateAccessRequests },
    prisma
  )
}

/**
 * Recomputes derived permissions for all users on a course.
 *
 * The set-based recomputation converges all rows for the course, choosing the
 * highest permission per user from these sources:
 * - direct permissions granted to users
 * - direct permissions granted to user groups
 * - ownership of the course
 *
 * Additionally, a recomputation of the derived permissions on all activities
 * contained in the course is triggered.
 *
 * @param params - Object containing course ID
 * @param params.id - ID of the course
 * @param params.updateAccessRequests - Flag to update access requests for the object
 * @param prisma - Prisma transaction client for database operations
 */
export async function recomputeCoursePermissionsObject(
  { id, updateAccessRequests }: { id: string; updateAccessRequests: boolean },
  prisma: PrismaTransactionClient
) {
  const courseExists = await recomputeCourseSubtreePermissions(
    { id, updateAccessRequests },
    prisma
  )

  if (!courseExists) {
    console.error(`Course with id ${id} not found`)
  }
}
