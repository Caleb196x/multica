-- name: ListIssuePrerequisites :many
SELECT i.id, i.number, i.title, i.status, i.project_id
FROM issue_dependency d
JOIN issue i ON i.id = d.depends_on_issue_id
WHERE i.workspace_id = sqlc.arg(workspace_id) AND d.issue_id = sqlc.arg(issue_id) AND d.type = 'blocked_by'
ORDER BY i.number;

-- name: LockIssuePrerequisites :exec
-- Serialize edits to the workspace graph before checking reachability.
SELECT pg_advisory_xact_lock(hashtextextended('issue_prerequisites:' || sqlc.arg(workspace_id)::uuid::text, 0));

-- name: IssuePrerequisiteWouldCycle :one
WITH RECURSIVE upstream(id) AS (
    SELECT sqlc.arg(prerequisite_id)::uuid
    UNION
    SELECT d.depends_on_issue_id
    FROM upstream u
    JOIN issue_dependency d ON d.issue_id = u.id
    JOIN issue i ON i.id = d.depends_on_issue_id
    WHERE d.type = 'blocked_by' AND i.workspace_id = sqlc.arg(workspace_id)
)
SELECT EXISTS(SELECT 1 FROM upstream WHERE id = sqlc.arg(issue_id)::uuid);

-- name: AddIssuePrerequisite :execrows
INSERT INTO issue_dependency (issue_id, depends_on_issue_id, type)
SELECT src.id, dst.id, 'blocked_by'
FROM issue src JOIN issue dst ON dst.workspace_id = src.workspace_id
WHERE src.workspace_id = sqlc.arg(workspace_id) AND src.id = sqlc.arg(issue_id) AND dst.id = sqlc.arg(prerequisite_id)
  AND NOT EXISTS (
    SELECT 1 FROM issue_dependency d
    WHERE d.issue_id = src.id AND d.depends_on_issue_id = dst.id AND d.type = 'blocked_by'
  );

-- name: RemoveIssuePrerequisite :execrows
DELETE FROM issue_dependency d USING issue i
WHERE i.workspace_id = sqlc.arg(workspace_id) AND i.id = d.issue_id AND d.issue_id = sqlc.arg(issue_id)
  AND d.depends_on_issue_id = sqlc.arg(prerequisite_id) AND d.type = 'blocked_by';
