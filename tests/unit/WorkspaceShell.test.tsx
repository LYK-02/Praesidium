import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { useGraphStore } from "../../src/state/graphStore";
import { useUiStore } from "../../src/state/uiStore";
import { useWorkspaceStore } from "../../src/state/workspaceStore";

const invokeMock = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

afterEach(() => {
  cleanup();
  invokeMock.mockReset();
  useWorkspaceStore.getState().reset();
  useGraphStore.getState().resetCamera();
  useGraphStore.getState().selectNode(null);
  useUiStore.setState({
    sidebarOpen: true,
    contextOpen: true,
    warningsDismissed: false,
  });
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
});

describe("WorkspaceShell", () => {
  it("renders three-region layout and falls back cleanly in browser preview mode", async () => {
    render(<App />);

    expect(
      screen.getByRole("heading", { name: "Praesidium" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Praesidium" })).toBeInTheDocument();
    expect(screen.queryByText("PRAESIDIUM")).not.toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "Workspace sidebar" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("main", { name: "Knowledge graph canvas" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "Context inspector" }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Browser preview")).toBeInTheDocument();
    });
  });

  it("toggles sidebar and context panel cleanly via accessible buttons", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Browser preview")).toBeInTheDocument();
    });

    const sidebarToggle = screen.getByRole("button", { name: "Hide sidebar" });
    fireEvent.click(sidebarToggle);
    expect(
      screen.queryByRole("complementary", { name: "Workspace sidebar" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Show sidebar" }),
    ).toHaveAttribute("aria-expanded", "false");

    const detailsToggle = screen.getByRole("button", { name: "Hide details" });
    fireEvent.click(detailsToggle);
    expect(
      screen.queryByRole("complementary", { name: "Context inspector" }),
    ).not.toBeInTheDocument();
  });

  it("reports DESKTOP_RUNTIME_REQUIRED when Choose workspace is clicked outside Tauri", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Browser preview")).toBeInTheDocument();
    });

    const buttons = screen.getAllByRole("button", { name: "Choose workspace" });
    const primaryButton = buttons[0];
    expect(primaryButton).toBeDefined();
    if (primaryButton) {
      fireEvent.click(primaryButton);
    }

    await waitFor(() => {
      expect(screen.getByText("DESKTOP_RUNTIME_REQUIRED")).toBeInTheDocument();
    });
  });

  it("queries typed Tauri get_shell_info command when Tauri runtime is present", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    invokeMock.mockResolvedValueOnce({
      appName: "Praesidium",
      version: "0.1.0",
      platform: "linux",
      arch: "x86_64",
      offlineMode: true,
      workspaceLoaded: false,
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Tauri desktop")).toBeInTheDocument();
    });
    expect(invokeMock).toHaveBeenCalledWith("get_shell_info");
    expect(screen.getByText("linux/x86_64")).toBeInTheDocument();
  });

  it("renders structured AppError when Tauri shell IPC fails", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    invokeMock.mockRejectedValueOnce({
      code: "SHELL_IPC_FAILED",
      message: "Backend rejected test call.",
      recoverable: true,
      action: "retry",
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.getByText("SHELL_IPC_FAILED")).toBeInTheDocument();
    expect(screen.getByText("Backend rejected test call.")).toBeInTheDocument();
  });
});
