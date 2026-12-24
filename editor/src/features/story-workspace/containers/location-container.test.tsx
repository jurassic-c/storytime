import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import {
  createLocationOnSet,
  createSetAndAttach,
} from "../story-graph-mutations.js";
import { setupUser } from "@/test/setup-user";

import { LocationContainer } from "./location-container.js";

function documentWithLocation() {
  const base = createTestMinimalStoryDocument("story_loc_container");
  const sceneId = base.entry.sceneId;
  const withSet = createSetAndAttach(base, sceneId, {
    name: "Harbor pier",
    id: "harbor_pier",
  });
  return createLocationOnSet(withSet, "harbor_pier", {
    name: "Pier rail",
    id: "pier_rail",
  });
}

function renderLocation(onDocumentChange = vi.fn(), onDeleted = vi.fn()) {
  const document = documentWithLocation();
  const sceneId = document.entry.sceneId;
  return {
    onDocumentChange,
    ...render(
      <MemoryRouter
        initialEntries={[
          `/stories/story_loc_container/scenes/${sceneId}/sets/harbor_pier/locations/pier_rail`,
        ]}
      >
        <Routes>
          <Route
            path="/stories/:storyId/scenes/:sceneId/sets/:setId/locations/:locationId"
            element={
              <LocationContainer
                document={document}
                storyId="story_loc_container"
                sceneId={sceneId}
                setId="harbor_pier"
                locationId="pier_rail"
                onDocumentChange={onDocumentChange}
                onDeleted={onDeleted}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    ),
  };
}

describe("LocationContainer", () => {
  it("renders name and id fields with placement note", () => {
    renderLocation();
    expect(screen.getByRole("heading", { level: 2, name: /pier rail/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^id/i)).toBeInTheDocument();
    expect(screen.getByText(/present on set/i)).toBeInTheDocument();
    expect(screen.getByText(/characters/i)).toBeInTheDocument();
  });

  it("persists name and manual ID override when ID commits before name debounce", async () => {
    let latest = documentWithLocation();

    function StatefulLocationEditor() {
      const [document, setDocument] = useState(latest);
      const [locationId, setLocationId] = useState("pier_rail");
      const sceneId = document.entry.sceneId;
      return (
        <MemoryRouter
          initialEntries={[
            `/stories/story_loc_container/scenes/${sceneId}/sets/harbor_pier/locations/${locationId}`,
          ]}
        >
          <Routes>
            <Route
              path="/stories/:storyId/scenes/:sceneId/sets/:setId/locations/:locationId"
              element={
                <LocationContainer
                  document={document}
                  storyId="story_loc_container"
                  sceneId={sceneId}
                  setId="harbor_pier"
                  locationId={locationId}
                  onDocumentChange={(next) => {
                    latest = next;
                    setDocument(next);
                  }}
                  onLocationIdChange={setLocationId}
                />
              }
            />
          </Routes>
        </MemoryRouter>
      );
    }

    render(<StatefulLocationEditor />);

    fireEvent.change(screen.getByLabelText(/^name/i), {
      target: { value: "North rail" },
    });
    fireEvent.change(screen.getByLabelText(/^id/i), {
      target: { value: "north_rail" },
    });
    fireEvent.blur(screen.getByLabelText(/^id/i));

    await waitFor(() => {
      const location = latest.libraries.sets?.[0]?.locations?.find(
        (item) => item.id === "north_rail",
      );
      expect(location?.name).toBe("North rail");
      expect(location?.identity?.idOverride).toBe(true);
    });
  });

  it("adds a location field definition and persists a value on the location", async () => {
    const user = setupUser();

    function StatefulLocationEditor() {
      const [document, setDocument] = useState(documentWithLocation());
      const sceneId = document.entry.sceneId;
      return (
        <MemoryRouter
          initialEntries={[
            `/stories/story_loc_container/scenes/${sceneId}/sets/harbor_pier/locations/pier_rail`,
          ]}
        >
          <Routes>
            <Route
              path="/stories/:storyId/scenes/:sceneId/sets/:setId/locations/:locationId"
              element={
                <LocationContainer
                  document={document}
                  storyId="story_loc_container"
                  sceneId={sceneId}
                  setId="harbor_pier"
                  locationId="pier_rail"
                  onDocumentChange={setDocument}
                />
              }
            />
          </Routes>
        </MemoryRouter>
      );
    }

    render(<StatefulLocationEditor />);

    await user.click(screen.getByRole("button", { name: /add location field/i }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText(/^label/i), "Capacity");
    await user.click(within(dialog).getByRole("button", { name: /^add field$/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/^capacity$/i)).toBeInTheDocument();
    });

    const capacityField = screen.getByLabelText(/^capacity$/i);
    await user.clear(capacityField);
    await user.type(capacityField, "9");

    await waitFor(() => {
      expect(capacityField).toHaveValue("9");
    });
  });

  it("delete dialog removes location on confirm with zero usages", async () => {
    const user = setupUser();
    const onDocumentChange = vi.fn();
    const onDeleted = vi.fn();
    renderLocation(onDocumentChange, onDeleted);

    await user.click(screen.getByRole("button", { name: /^delete location$/i }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText(/no references found/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /^delete location$/i }));
    await waitFor(() => {
      expect(onDocumentChange).toHaveBeenCalled();
    });
    expect(onDeleted).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls[0]![0] as ReturnType<typeof documentWithLocation>;
    expect(next.libraries.sets?.[0]?.locations).toEqual([]);
  });
});