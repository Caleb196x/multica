package handler

import (
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func (h *Handler) ListIssuePrerequisites(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.loadIssueForUser(w, r, chi.URLParam(r, "id"))
	if !ok {
		return
	}
	hidden, ok := h.requestHiddenProjects(w, r, uuidToString(issue.WorkspaceID))
	if !ok {
		return
	}
	rows, err := h.Queries.ListIssuePrerequisites(r.Context(), db.ListIssuePrerequisitesParams{WorkspaceID: issue.WorkspaceID, IssueID: issue.ID})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list prerequisites")
		return
	}
	prefix := h.getIssuePrefix(r.Context(), issue.WorkspaceID)
	result := make([]IssueRefResponse, 0, len(rows))
	for _, row := range rows {
		if hidden.CanSeeProject(row.ProjectID) {
			result = append(result, IssueRefResponse{ID: uuidToString(row.ID), Identifier: prefix + "-" + strconv.Itoa(int(row.Number)), Title: row.Title, Status: row.Status})
		}
	}
	writeJSON(w, http.StatusOK, result)
}

func (h *Handler) SetIssuePrerequisite(w http.ResponseWriter, r *http.Request) {
	issue, ok := h.loadIssueForUser(w, r, chi.URLParam(r, "id"))
	if !ok {
		return
	}
	target, ok := h.loadIssueForUser(w, r, chi.URLParam(r, "prerequisiteId"))
	if !ok {
		return
	}
	ctx := r.Context()
	tx, err := h.TxStarter.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer tx.Rollback(ctx)
	q := h.Queries.WithTx(tx)
	if err = q.LockIssuePrerequisites(ctx, issue.WorkspaceID); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to lock prerequisites")
		return
	}
	var changed int64
	if r.Method == http.MethodPut {
		cycle, checkErr := q.IssuePrerequisiteWouldCycle(ctx, db.IssuePrerequisiteWouldCycleParams{WorkspaceID: issue.WorkspaceID, IssueID: issue.ID, PrerequisiteID: target.ID})
		if checkErr != nil {
			writeError(w, http.StatusInternalServerError, "failed to check prerequisites")
			return
		}
		if cycle {
			writeError(w, http.StatusConflict, "circular issue dependency")
			return
		}
		changed, err = q.AddIssuePrerequisite(ctx, db.AddIssuePrerequisiteParams{WorkspaceID: issue.WorkspaceID, IssueID: issue.ID, PrerequisiteID: target.ID})
	} else {
		changed, err = q.RemoveIssuePrerequisite(ctx, db.RemoveIssuePrerequisiteParams{WorkspaceID: issue.WorkspaceID, IssueID: issue.ID, PrerequisiteID: target.ID})
	}
	if err != nil || tx.Commit(ctx) != nil {
		writeError(w, http.StatusInternalServerError, "failed to update prerequisites")
		return
	}
	if changed > 0 {
		wsID := uuidToString(issue.WorkspaceID)
		actorType, actorID := h.resolveActor(r, requestUserID(r), wsID)
		h.publish(protocol.EventIssuePrerequisitesChanged, wsID, actorType, actorID, map[string]any{"issue_id": uuidToString(issue.ID)})
	}
	w.WriteHeader(http.StatusNoContent)
}
