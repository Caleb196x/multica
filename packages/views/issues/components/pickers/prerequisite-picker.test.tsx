import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import type { Issue } from "@multica/core/types";
import { renderWithI18n } from "../../../test/i18n";
import { PrerequisitePicker } from "./prerequisite-picker";

const list = vi.fn();
const set = vi.fn();
const search = vi.fn();
vi.mock("@multica/core/api", async (importOriginal) => ({
  ...await importOriginal<typeof import("@multica/core/api")>(),
  api: {
    listIssuePrerequisites: () => list(),
    setIssuePrerequisite: (...args: unknown[]) => set(...args),
    searchIssues: () => search(),
  },
}));

it("keeps the picker open to add a search result and remove a previous selection", async () => {
  const user = userEvent.setup();
  const issues = ["Current", "First", "Second"].map((title, i) => ({
    id: String(i), workspace_id: "ws", identifier: "MUL-" + i, title, status: "todo",
  } as Issue));
  const selected = new Set(["1"]);
  list.mockImplementation(async () => issues.filter((item) => selected.has(item.id)));
  set.mockImplementation(async (_: string, id: string, checked: boolean) => {
    if (checked) selected.add(id);
    else selected.delete(id);
  });
  search.mockResolvedValue({ issues });
  renderWithI18n(
    <QueryClientProvider client={new QueryClient()}>
      <PrerequisitePicker wsId="ws" issueId="0" issues={issues.slice(0, 2)} defaultOpen />
    </QueryClientProvider>,
  );
  const input = await screen.findByPlaceholderText("Search issues...");
  await user.type(input, "Second");
  await screen.findByText("Second");
  expect(screen.queryByText("Current")).toBeNull();
  await user.click(screen.getByText("Second"));
  await waitFor(() => expect(screen.getAllByText("Second")).toHaveLength(2));
  await user.clear(input);
  await user.click(await within(screen.getByRole("dialog")).findByText("First"));
  await waitFor(() => expect(set).toHaveBeenLastCalledWith("0", "1", false));
  expect(set).toHaveBeenNthCalledWith(1, "0", "2", true);
});
