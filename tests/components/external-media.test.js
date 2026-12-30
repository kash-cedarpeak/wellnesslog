import { expect, test, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import ExercisePlay from "../../src/ExercisePlay.svelte";
import BrandSuggestions from "../../src/BrandSuggestions.svelte";

test("a failed thumbnail keeps keyboard playback available without loading a player", async () => {
  const video = vi.fn();
  const user = userEvent.setup();
  const player = {
    provider: "YouTube",
    thumbnail: "https://example.invalid/thumbnail.jpg",
  };
  render(ExercisePlay, { name: "Squat", player, video });
  const button = screen.getByRole("button", { name: "Play Squat on YouTube" });
  const image = button.querySelector("img");
  expect(image.getAttribute("referrerpolicy")).toBe("no-referrer");
  expect(image.getAttribute("crossorigin")).toBe("anonymous");
  await fireEvent.error(image);
  expect(button.querySelector("img")).toBeNull();
  expect(document.querySelector("iframe")).toBeNull();
  expect(video).not.toHaveBeenCalled();
  await user.tab();
  await user.keyboard("{Enter}");
  expect(video).toHaveBeenCalledExactlyOnceWith("Squat", true);
});

test("switching supplements clears the previous product links and strengths", async () => {
  const { rerender } = render(BrandSuggestions, { name: "Garlic extract" });
  const links = screen.getAllByRole("link");
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) {
    expect(link.rel.split(" ")).toEqual(
      expect.arrayContaining(["noopener", "noreferrer"]),
    );
    expect(link.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(link.target).toBe("_blank");
  }
  expect(screen.getByText(/mg.*capsules/)).toBeTruthy();
  await rerender({ name: "Cocoa flavanols" });
  for (const [name, asin] of [
    [/CocoaVia.*Cardio Health/, "B0BLDRVR7J"],
    [/CocoaVia.*powder/, "B09FTPX1Y2"],
  ]) {
    expect(screen.getByRole("link", { name }).href).toBe("https://www.amazon.com/dp/" + asin);
  }
  await rerender({ name: "Unlisted example" });
  expect(
    screen.queryByRole("region", { name: "Brand suggestions" }),
  ).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();
});
