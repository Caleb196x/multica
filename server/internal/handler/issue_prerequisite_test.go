package handler

import (
	"net/http"
	"testing"

	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestIssuePrerequisites(t *testing.T) {
	a := dbfx.Issue(t, "prerequisite A")
	b := dbfx.Issue(t, "prerequisite B")
	c := dbfx.Issue(t, "prerequisite C")
	d := dbfx.Issue(t, "prerequisite D")
	set := func(method, source, target string, status int) {
		t.Helper()
		req := withURLParams(newRequest(method, "/api/issues/"+source+"/prerequisites/"+target, nil), "id", source, "prerequisiteId", target)
		testutil.Call(t, testHandler.SetIssuePrerequisite, req).Want(status)
	}
	list := func(source string) []IssueRefResponse {
		t.Helper()
		var refs []IssueRefResponse
		req := withURLParam(newRequest("GET", "/api/issues/"+source+"/prerequisites", nil), "id", source)
		testutil.Call(t, testHandler.ListIssuePrerequisites, req).Want(http.StatusOK).JSON(&refs)
		return refs
	}
	set("PUT", a, a, http.StatusConflict)
	set("PUT", a, b, http.StatusNoContent)
	set("PUT", a, b, http.StatusNoContent)
	set("PUT", a, c, http.StatusNoContent)
	if got := list(a); len(got) != 2 {
		t.Fatalf("expected two distinct prerequisites, got %+v", got)
	}
	set("PUT", b, d, http.StatusNoContent)
	set("PUT", d, a, http.StatusConflict)
	set("DELETE", a, b, http.StatusNoContent)
	if got := list(a); len(got) != 1 || got[0].ID != c || got[0].Identifier == "" {
		t.Fatalf("expected only C, got %+v", got)
	}
	set("PUT", d, a, http.StatusNoContent)
	set("DELETE", a, c, http.StatusNoContent)
	if got := list(a); len(got) != 0 {
		t.Fatalf("expected empty prerequisites, got %+v", got)
	}
	other := dbfx.Workspace(t, "Other prerequisites", "other-prereqs-"+a)
	foreign := dbfx.Issue(t, "foreign", testutil.Cols{"workspace_id": other})
	set("PUT", a, foreign, http.StatusNotFound)
}
