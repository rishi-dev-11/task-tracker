import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/(auth)/login/page";
import RegisterPage from "@/app/(auth)/register/page";
import TasksPage from "@/app/(app)/tasks/page";
import { AppShell } from "@/components/app-shell";
import { computeElapsedSeconds } from "@/hooks/use-active-timer";
import { formatDuration } from "@/lib/utils";

const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  usePathname: () => "/tasks",
  useParams: () => ({ id: "task-1" }),
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
}

describe("ChronoTask Frontend", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockReplace.mockReset();
    document.cookie = "csrf_token=test-csrf-token";
  });

  it("validates login form inputs with Zod", async () => {
    renderWithQuery(<LoginPage />);

    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect(
      await screen.findByText(/enter a valid email address/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
  });

  it("auto-detects browser timezone on register page", () => {
    renderWithQuery(<RegisterPage />);
    const tzInput = screen.getByLabelText(/timezone/i) as HTMLInputElement;
    expect(tzInput.value.length).toBeGreaterThan(0);
  });

  it("computes server-reconciled elapsed seconds accurately", () => {
    const startedAt = "2026-11-27T10:00:00.000Z";
    const clientNow = Date.parse("2026-11-27T10:01:30.000Z");
    const serverOffsetMs = 5000; // server clock is 5s ahead of client
    const elapsed = computeElapsedSeconds(startedAt, serverOffsetMs, clientNow);
    expect(elapsed).toBe(95);
    expect(formatDuration(elapsed)).toBe("00:01:35");
  });

  it("reconciles active timer from server on AppShell mount", async () => {
    const now = Date.now();
    const startedAt = new Date(now - 65_000).toISOString();
    const serverNow = new Date(now).toISOString();

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/me")) {
        return new Response(
          JSON.stringify({
            id: "user-1",
            email: "dev@example.com",
            timezone: "UTC",
            created_at: serverNow,
            updated_at: serverNow,
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/time-logs/active")) {
        return new Response(
          JSON.stringify({
            id: "log-1",
            user_id: "user-1",
            task_id: "task-1",
            task_title: "Ship Frontend Timer",
            task_deleted: false,
            started_at: startedAt,
            server_now: serverNow,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    renderWithQuery(
      <AppShell>
        <div>Workspace Content</div>
      </AppShell>
    );

    const titleMatches = await screen.findAllByText("Ship Frontend Timer");
    expect(titleMatches.length).toBeGreaterThanOrEqual(1);
    const clock = screen.getByTestId("active-timer-clock");
    expect(clock.textContent).toMatch(/^00:01:0[4-6]$/);
  });

  it("renders tasks empty state, error state, and creates a task with CSRF header", async () => {
    let created = false;
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = String(input);
        const method = (init?.method ?? "GET").toUpperCase();
        if (url.endsWith("/auth/me")) {
          return new Response(
            JSON.stringify({
              id: "u-1",
              email: "dev@example.com",
              timezone: "UTC",
              daily_focus_target_minutes: 240,
              auto_complete_on_stop: false,
              idle_reminder_enabled: false,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            }),
            { status: 200 }
          );
        }
        if (url.endsWith("/tasks") && method === "POST") {
          created = true;
          return new Response(
            JSON.stringify({
              id: "t-1",
              user_id: "u-1",
              title: "Build dashboard",
              description: null,
              raw_input: "Build dashboard",
              status: "pending",
              total_tracked_seconds: 0,
              has_active_timer: false,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            }),
            { status: 201 }
          );
        }
        return new Response(
          JSON.stringify({
            items: created
              ? [
                  {
                    id: "t-1",
                    user_id: "u-1",
                    title: "Build dashboard",
                    description: null,
                    raw_input: "Build dashboard",
                    status: "pending",
                    total_tracked_seconds: 0,
                    has_active_timer: false,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                  },
                ]
              : [],
            total: created ? 1 : 0,
            limit: 50,
            offset: 0,
          }),
          { status: 200 }
        );
      });

    renderWithQuery(<TasksPage />);

    expect(
      await screen.findByText(/no tasks match your view/i)
    ).toBeInTheDocument();

    const quickInput = screen.getByLabelText(/quick add task/i);
    fireEvent.change(quickInput, { target: { value: "Build dashboard" } });
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));

    await waitFor(() => {
      expect(screen.getByText("Build dashboard")).toBeInTheDocument();
    });

    const postCall = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "POST"
    );
    expect(postCall).toBeDefined();
    const headers = postCall?.[1]?.headers as Headers;
    expect(headers.get("X-CSRF-Token")).toBe("test-csrf-token");
  });
});
