import { createTranslator } from "@pibot/i18n";
import type { Settings } from "@pibot/protocol";
import {
  NavigationContext,
  type NavigationValue,
  type Peer,
  RpcContext,
  SettingsContext,
  WorkspaceContext,
  type WorkspaceValue,
} from "@pibot/renderer-kit";
import { parseHTML } from "linkedom";
import { act, type ReactNode, useState } from "react";
import { createRoot } from "react-dom/client";
import { assert, describe, expect, it, onTestFinished, vi } from "vitest";
import { PersonalTodoList } from "./PersonalTodoList.tsx";
import { PersonalTodoRow, type TodoWithOrigin } from "./PersonalTodoRow.tsx";
import { msUntilNextLocalMidnight } from "./use-current-day.ts";

function makeTodo(overrides: Partial<TodoWithOrigin> = {}): TodoWithOrigin {
  return {
    id: "todo-1",
    title: "Renew passport",
    status: "open",
    dueAt: null,
    endAt: null,
    color: "apricot",
    sticker: null,
    sourceBotId: null,
    sourceConversationId: null,
    createdAt: "2026-12-31T15:00:00.000Z",
    updatedAt: "2026-12-31T15:00:00.000Z",
    ...overrides,
  };
}

async function mountWithClock(
  initialTime: Date,
  renderTree: (calls: Array<{ method: string; params: unknown }>) => ReactNode,
  options: { personalTodoView?: "list" | "calendar"; openRows?: TodoWithOrigin[] } = {},
) {
  vi.useFakeTimers();
  vi.setSystemTime(initialTime);
  const { window, document } = parseHTML("<html><body><main></main></body></html>");
  vi.stubGlobal("window", window);
  vi.stubGlobal("document", document);
  vi.stubGlobal("Node", window.Node);
  vi.stubGlobal("HTMLElement", window.HTMLElement);
  vi.stubGlobal("Event", window.Event);
  vi.stubGlobal("MouseEvent", window.MouseEvent);
  vi.stubGlobal("KeyboardEvent", window.KeyboardEvent);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

  const container = document.querySelector("main");
  assert(container);
  const root = createRoot(container);
  onTestFinished(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const calls: Array<{ method: string; params: unknown }> = [];
  const openRows = options.openRows ?? [makeTodo()];
  const peer = {
    call: vi.fn(async (method: string, params: unknown) => {
      calls.push({ method, params });
      if (method === "personalTodos.list") {
        const status = (params as { status?: string } | undefined)?.status;
        return status === "done" ? [] : openRows;
      }
      if (method === "personalTodos.counts") {
        return { open: openRows.length, done: 0 };
      }
      if (method === "personalTodos.update") {
        const input = params as Record<string, unknown>;
        return makeTodo({
          id: String(input.id ?? "todo-1"),
          title: String(input.title ?? "Renew passport"),
          dueAt: (input.dueAt as string | null) ?? null,
          endAt: (input.endAt as string | null) ?? null,
        });
      }
      return undefined;
    }),
    on: vi.fn(() => () => {}),
  } as unknown as Peer;

  const t = createTranslator("en");
  const settings: Settings = {
    language: "en",
    theme: "system",
    onboardingCompleted: true,
    openAtLogin: false,
    showTrayIcon: true,
    closeToTrayHintShown: false,
    personalTodoView: options.personalTodoView ?? "list",
  };
  const navigation = {
    route: { kind: "inbox" },
    navigate: vi.fn(),
    openConversation: vi.fn(),
  } as unknown as NavigationValue;
  const workspace = {
    bots: [],
    groups: [],
    conversations: [],
    refresh: vi.fn(),
  } as unknown as WorkspaceValue;

  await act(async () => {
    root.render(
      <SettingsContext.Provider
        value={{
          t,
          language: "en",
          theme: settings.theme,
          network: undefined,
          settings,
          update: vi.fn(async () => {}),
        }}
      >
        <RpcContext.Provider
          value={{
            peer,
            state: "ready",
            consumeNavigation: () => undefined,
          }}
        >
          <NavigationContext.Provider value={navigation}>
            <WorkspaceContext.Provider value={workspace}>
              {renderTree(calls)}
            </WorkspaceContext.Provider>
          </NavigationContext.Provider>
        </RpcContext.Provider>
      </SettingsContext.Provider>,
    );
  });

  const buttonByText = (matcher: string | RegExp) => {
    const match = Array.from(container.querySelectorAll("button")).find((button) => {
      const text = button.textContent?.trim() ?? "";
      return typeof matcher === "string" ? text === matcher : matcher.test(text);
    });
    assert(match, `Expected button matching ${String(matcher)}`);
    return match;
  };

  return { container, document, window, calls, buttonByText };
}

describe("overnight to-do date refresh", () => {
  it("computes delay until just after local midnight", () => {
    const oneMinuteBefore = new Date(2026, 11, 31, 23, 59, 0, 0);
    expect(msUntilNextLocalMidnight(oneMinuteBefore)).toBe(60_050);
  });

  it("saves Jan 2 for Tomorrow and Jan 1 for Today after staying open overnight", async () => {
    function Harness() {
      const [editing, setEditing] = useState(false);
      return (
        <PersonalTodoRow
          todo={makeTodo()}
          editing={editing}
          onStartEdit={() => setEditing(true)}
          onStopEdit={() => setEditing(false)}
          onChanged={async () => {}}
          onDelete={() => {}}
          onHandedOff={() => {}}
          onReclaim={() => {}}
          close={() => {}}
        />
      );
    }

    const { calls, buttonByText } = await mountWithClock(new Date(2026, 11, 31, 23, 59, 0), () => (
      <Harness />
    ));

    // Cross local midnight into Jan 1, 2027 00:01.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000);
    });

    await act(async () => {
      buttonByText("Renew passport").click();
    });
    await act(async () => {
      buttonByText("Tomorrow").click();
    });
    await act(async () => {
      buttonByText(/^Done/).click();
    });

    const firstUpdate = calls.find((entry) => entry.method === "personalTodos.update");
    expect(firstUpdate?.params).toMatchObject({ id: "todo-1", dueAt: "2027-01-02" });

    // Re-open and choose Today -> must save 2027-01-01, not 2026-12-31.
    await act(async () => {
      buttonByText("Renew passport").click();
    });
    await act(async () => {
      buttonByText("Today").click();
    });
    await act(async () => {
      buttonByText(/^Done/).click();
    });

    const updates = calls.filter((entry) => entry.method === "personalTodos.update");
    expect(updates).toHaveLength(2);
    expect(updates[1]?.params).toMatchObject({ id: "todo-1", dueAt: "2027-01-01" });
  });

  it("refreshes an already-open editor overnight without overwriting an existing draft choice", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    onTestFinished(() => errorSpy.mockRestore());

    function Harness() {
      const [editing, setEditing] = useState(true);
      return (
        <PersonalTodoRow
          todo={makeTodo({ dueAt: "2026-12-20" })}
          editing={editing}
          onStartEdit={() => setEditing(true)}
          onStopEdit={() => setEditing(false)}
          onChanged={async () => {}}
          onDelete={() => {}}
          onHandedOff={() => {}}
          onReclaim={() => {}}
          close={() => {}}
        />
      );
    }

    // Thursday Dec 31: Tomorrow and Friday both resolve to 2027-01-01, verifying no duplicate React keys.
    const { container, calls, buttonByText } = await mountWithClock(
      new Date(2026, 11, 31, 23, 59, 0),
      () => <Harness />,
    );

    expect(errorSpy).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Friday 1/1");

    // Midnight rollover refreshes the Friday chip label while keeping the open draft's date intact.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000);
    });
    expect(container.textContent).toContain("Friday 1/8");

    // Save without clicking a chip -> preserves the existing draft date (2026-12-20).
    await act(async () => {
      buttonByText(/^Done/).click();
    });
    const firstUpdate = calls.find((entry) => entry.method === "personalTodos.update");
    expect(firstUpdate?.params).toMatchObject({ id: "todo-1", dueAt: "2026-12-20" });
  });

  it("recovers after system sleep via window focus even before timers catch up", async () => {
    function Harness() {
      const [editing, setEditing] = useState(true);
      return (
        <PersonalTodoRow
          todo={makeTodo()}
          editing={editing}
          onStartEdit={() => setEditing(true)}
          onStopEdit={() => setEditing(false)}
          onChanged={async () => {}}
          onDelete={() => {}}
          onHandedOff={() => {}}
          onReclaim={() => {}}
          close={() => {}}
        />
      );
    }

    const { container, window, calls, buttonByText } = await mountWithClock(
      new Date(2026, 11, 31, 23, 59, 0),
      () => <Harness />,
    );
    expect(container.textContent).toContain("Friday 1/1");

    // Simulate OS sleep: wall clock jumps forward without advancing timers, then window regains focus.
    vi.setSystemTime(new Date(2027, 0, 1, 9, 0, 0));
    await act(async () => {
      window.dispatchEvent(new window.Event("focus"));
    });

    expect(container.textContent).toContain("Friday 1/8");
    await act(async () => {
      buttonByText("Tomorrow").click();
    });
    await act(async () => {
      buttonByText(/^Done/).click();
    });
    const update = calls.find((entry) => entry.method === "personalTodos.update");
    expect(update?.params).toMatchObject({ id: "todo-1", dueAt: "2027-01-02" });
  });

  it("advances untouched calendar selection across midnight and saves live Tomorrow in the move menu", async () => {
    const { container, calls, buttonByText } = await mountWithClock(
      new Date(2026, 11, 31, 23, 59, 0),
      () => <PersonalTodoList close={() => {}} onPendingOpenTodo={() => {}} />,
      { personalTodoView: "calendar", openRows: [makeTodo()] },
    );

    // Open the undated item's move menu before midnight.
    const moveBtn = container.querySelector('button[aria-label="Move to…"]');
    assert(moveBtn instanceof window.HTMLButtonElement);
    await act(async () => {
      moveBtn.click();
    });

    // Roll past midnight while the calendar and menu remain open.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000);
    });

    // Selected day (untouched) advanced to Jan 1, 2027 and Tomorrow menu item saves Jan 2, 2027.
    expect(container.textContent).toContain("January 2027");

    await act(async () => {
      buttonByText("Tomorrow").click();
    });

    const update = calls.find((entry) => entry.method === "personalTodos.update");
    expect(update?.params).toMatchObject({ id: "todo-1", dueAt: "2027-01-02" });
  });

  it("preserves a manually selected calendar day across midnight", async () => {
    const { container } = await mountWithClock(
      new Date(2026, 11, 31, 23, 59, 0),
      () => <PersonalTodoList close={() => {}} onPendingOpenTodo={() => {}} />,
      { personalTodoView: "calendar", openRows: [makeTodo()] },
    );

    const dec20 = Array.from(container.querySelectorAll("button")).find((button) =>
      (button.getAttribute("aria-label") ?? "").includes("December 20"),
    );
    assert(dec20 instanceof window.HTMLButtonElement);
    await act(async () => {
      dec20.click();
    });
    expect(dec20.getAttribute("aria-pressed")).toBe("true");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000);
    });

    // Manual selection stays on December 20, 2026 instead of jumping to January 1, 2027.
    expect(container.textContent).toContain("December 2026");
    expect(dec20.getAttribute("aria-pressed")).toBe("true");
  });
});
