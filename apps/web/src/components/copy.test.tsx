import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CopyBlock, SecretOnce } from "./copy";

afterEach(cleanup);

it("shows a short note under the command", () => {
  render(<CopyBlock label="Install" text="npm i x" note="Run it in your agent's folder." />);
  expect(screen.getByText("Run it in your agent's folder.")).toBeTruthy();
  expect(screen.queryByText("What this does")).toBeNull();
});

it("folds a long note away until it's asked for", () => {
  const note = "It finds your framework and changes one line. ".repeat(6);
  render(<CopyBlock label="Install" text="npm i x" note={note} />);
  const trigger = screen.getByRole("button", { name: "What this does" });
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByText(/It finds your framework/)).toBeTruthy();
});

it("leaves a note that is markup alone", () => {
  render(
    <CopyBlock
      label="Run"
      text="x"
      note={
        <>
          Replace <code>x</code> first.
        </>
      }
    />,
  );
  expect(screen.queryByText("What this does")).toBeNull();
});

it("names a secret shown once above its value", () => {
  render(
    <SecretOnce label="Your webhook secret" value="whsec_abc">
      Check the bonded-signature header of each call with it.
    </SecretOnce>,
  );
  expect(screen.getByText("Your webhook secret")).toBeTruthy();
  expect(screen.getByLabelText("Your webhook secret").textContent).toBe("whsec_abc");
  expect(screen.getByText(/Shown once\./)).toBeTruthy();
});
