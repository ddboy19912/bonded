import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import * as shareCardLib from "../lib/share-card";
import { loadBondedIndex } from "../lib/bonded-index";
import { finishedRun } from "../test/byoa-fixtures";
import { CopyShareCardButton } from "./share-card-button";
import { ShareReport } from "./share-report";
import { BondedIndexView } from "../pages/BondedIndex";
import { IndexModelView } from "../pages/IndexModel";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Copy image for X / LinkedIn button", () => {
  const index = loadBondedIndex();
  const opus = index.entries.find((e) => e.model === "claude-opus-5-5")!;

  it("copies the PNG card on click and shows confirmation", async () => {
    const copy = vi.spyOn(shareCardLib, "copyShareCardImage").mockResolvedValue("copied");
    const card = shareCardLib.modelShareCard(opus, opus, "all");
    render(<CopyShareCardButton card={card} />);
    const btn = screen.getByRole("button", { name: "Copy image for X / LinkedIn" });
    fireEvent.click(btn);
    await waitFor(() => expect(copy).toHaveBeenCalledWith(card));
    expect(await screen.findByText("Image copied")).toBeTruthy();
  });

  it("downloads the PNG card when the download icon button is clicked", async () => {
    const download = vi.spyOn(shareCardLib, "downloadShareCardImage").mockResolvedValue(true);
    const card = shareCardLib.modelShareCard(opus, opus, "all");
    render(<CopyShareCardButton card={card} />);
    fireEvent.click(screen.getByRole("button", { name: "Download PNG card" }));
    await waitFor(() => expect(download).toHaveBeenCalledWith(card));
    expect(await screen.findByText("PNG saved")).toBeTruthy();
  });

  it("is rendered on /index, /index/:slug, and ShareReport", () => {
    render(
      <MemoryRouter>
        <BondedIndexView index={index} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: "Copy image for X / LinkedIn" })).toBeTruthy();
    cleanup();

    render(
      <MemoryRouter>
        <IndexModelView index={index} slug="claude-opus-5-5" />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: "Copy image for X / LinkedIn" })).toBeTruthy();
    cleanup();

    render(
      <ShareReport
        previewId="p1"
        session="sess"
        share={null}
        onChanged={() => {}}
        run={finishedRun()}
        world="vault"
      />,
    );
    expect(screen.getByRole("button", { name: "Copy image for X / LinkedIn" })).toBeTruthy();
  });
});
