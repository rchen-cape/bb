// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createStore, Provider } from "jotai";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BbNavigate } from "@get-bb/plugin-sdk/app";
import { PluginSlotMount } from "@/components/plugin/PluginSlotMount";
import { useBbNavigate } from "@/lib/plugin-sdk-hooks";
import {
  resetPluginSlotStoreForTest,
  setPluginSlotRegistrations,
} from "@/lib/plugin-slots";
import { makePluginRegistrationSet as registrationSet } from "@/test/fixtures/plugins";

const START_PATH = "/plugins/garden/docs";

interface SurfaceCase {
  name: string;
  pluginId: string;
  open(
    navigate: BbNavigate,
    target: { pluginId: string; path: string; subPath: string },
  ): boolean | undefined;
}

const SURFACES: readonly SurfaceCase[] = [
  {
    name: "toPluginPanel",
    pluginId: "orchard",
    open: (navigate, { path, subPath }) => {
      navigate.toPluginPanel(path, { subPath });
      return undefined;
    },
  },
  {
    name: "experimental_toOtherPluginPanel",
    pluginId: "garden",
    open: (navigate, target) =>
      navigate.experimental_toOtherPluginPanel(target),
  },
];

function RouteProbe() {
  const location = useLocation();
  return <output data-testid="route">{location.pathname}</output>;
}

function Probe({
  open,
  onResult,
}: {
  open: (navigate: BbNavigate) => boolean | undefined;
  onResult: (result: boolean | undefined) => void;
}) {
  const navigate = useBbNavigate();
  return (
    <button type="button" onClick={() => onResult(open(navigate))}>
      Open
    </button>
  );
}

function openFrom(
  pluginId: string,
  open: (navigate: BbNavigate) => boolean | undefined,
): boolean | undefined {
  const results: (boolean | undefined)[] = [];
  render(
    <Provider store={createStore()}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[START_PATH]}>
          <PluginSlotMount pluginId={pluginId} slotKind="test" slotId="probe">
            <Probe open={open} onResult={(result) => results.push(result)} />
          </PluginSlotMount>
          <RouteProbe />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  expect(results).toHaveLength(1);
  return results[0];
}

function route(): string | null {
  return screen.getByTestId("route").textContent;
}

beforeEach(() => {
  setPluginSlotRegistrations(
    "orchard",
    registrationSet({
      navPanels: [
        {
          id: "board",
          title: "Board",
          icon: "columns",
          path: "board",
          component: () => null,
        },
      ],
    }),
  );
});

afterEach(() => {
  cleanup();
  resetPluginSlotStoreForTest();
});

describe.each(SURFACES)("opening a plugin page with $name", (surface) => {
  it("goes to the panel route with each subPath segment encoded", () => {
    const result = openFrom(surface.pluginId, (navigate) =>
      surface.open(navigate, {
        pluginId: "orchard",
        path: "board",
        subPath: "pr/acme/web app/12",
      }),
    );
    expect(result).not.toBe(false);
    expect(route()).toBe("/plugins/orchard/board/pr/acme/web%20app/12");
  });
});

describe("experimental_toOtherPluginPanel", () => {
  it.each([
    { name: "a plugin that is not loaded", pluginId: "missing", path: "board" },
    {
      name: "a path the plugin did not register",
      pluginId: "orchard",
      path: "docs",
    },
  ])("returns false and stays put for $name", ({ pluginId, path }) => {
    const result = openFrom("garden", (navigate) =>
      navigate.experimental_toOtherPluginPanel({ pluginId, path }),
    );
    expect(result).toBe(false);
    expect(route()).toBe(START_PATH);
  });
});
