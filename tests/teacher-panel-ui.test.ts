import { describe, expect, it } from "vitest";
import { translateMessage } from "../src/i18n";
import {
  addTags,
  CLASS_LEVELS,
  MAX_TAGS,
  MAX_TAG_LENGTH,
  parseRosterFilters,
  removeTag,
  rosterHref,
  splitTagInput,
} from "../src/components/teacher-panel-ui";
import {
  CLASS_LEVELS as LIB_CLASS_LEVELS,
  MAX_TAGS as LIB_MAX_TAGS,
  MAX_TAG_LENGTH as LIB_MAX_TAG_LENGTH,
} from "../src/lib/classes";

describe("teacher panel helpers", () => {
  it("keeps the class limits in sync with the server library", () => {
    expect(CLASS_LEVELS).toEqual(LIB_CLASS_LEVELS);
    expect(MAX_TAGS).toBe(LIB_MAX_TAGS);
    expect(MAX_TAG_LENGTH).toBe(LIB_MAX_TAG_LENGTH);
  });

  it("parses roster filters from the query string, ignoring bad levels", () => {
    const params = new URLSearchParams("tab=students&class=abc&level=B1&tag=examen");
    expect(parseRosterFilters(params)).toEqual({ classId: "abc", level: "B1", tag: "examen" });
    expect(parseRosterFilters(new URLSearchParams("level=Z9&tag=%20repaso%20"))).toEqual({
      classId: "",
      level: "",
      tag: "repaso",
    });
    expect(parseRosterFilters(new URLSearchParams())).toEqual({ classId: "", level: "", tag: "" });
  });

  it("builds students-tab links with only the non-empty filters", () => {
    expect(rosterHref()).toBe("/app/teach?tab=students");
    expect(rosterHref({ classId: "c1", level: "", tag: "" })).toBe("/app/teach?tab=students&class=c1");
    expect(rosterHref({ classId: "c1", level: "A2", tag: "examen" })).toBe(
      "/app/teach?tab=students&class=c1&level=A2&tag=examen",
    );
    expect(rosterHref({ tag: "dos palabras" })).toBe("/app/teach?tab=students&tag=dos+palabras");
  });

  it("splits typed tags on commas and newlines and normalises spaces", () => {
    expect(splitTagInput(" examen ,repaso\n  oral  ")).toEqual(["examen", "repaso", "oral"]);
    expect(splitTagInput(", ,")).toEqual([]);
  });

  it("adds tags case-insensitively and removes them", () => {
    const first = addTags([], "Examen, examen,  Repaso  oral ");
    expect(first).toEqual({ tags: ["Examen", "Repaso oral"], error: "" });
    const second = addTags(first.tags, ["EXAMEN", "nuevo"]);
    expect(second).toEqual({ tags: ["Examen", "Repaso oral", "nuevo"], error: "" });
    expect(removeTag(second.tags, "repaso oral")).toEqual(["Examen", "nuevo"]);
  });

  it("refuses tags over the length limit and stops at the max count", () => {
    expect(addTags([], "a".repeat(MAX_TAG_LENGTH + 1))).toEqual({ tags: [], error: "length" });
    expect(addTags([], "a".repeat(MAX_TAG_LENGTH))).toEqual({ tags: ["a".repeat(MAX_TAG_LENGTH)], error: "" });

    const full = Array.from({ length: MAX_TAGS }, (_, index) => `tag-${index}`);
    expect(addTags(full, "extra")).toEqual({ tags: full, error: "max" });
    expect(addTags(full, "TAG-0, extra")).toEqual({ tags: full, error: "max" });
  });

  it("translates the new teacher and real-name library errors into Spanish", () => {
    expect(translateMessage("Enter your first and last name.", "es")).toBe("Escribe tu nombre y tus apellidos.");
    expect(translateMessage("Only teachers can do that.", "es")).toBe("Solo los profesores pueden hacer eso.");
    expect(translateMessage("Type at least 2 characters to search.", "es")).toBe(
      "Escribe al menos 2 caracteres para buscar.",
    );
    expect(translateMessage("A student can have at most 10 tags.", "es")).toBe(
      "Un alumno puede tener como máximo 10 etiquetas.",
    );
    expect(translateMessage("The weekly goal must be a whole number from 0 to 2000.", "es")).toBe(
      "El objetivo semanal debe ser un número entero de 0 a 2000.",
    );
    expect(translateMessage("Type at least 2 characters to search.", "en")).toBe(
      "Type at least 2 characters to search.",
    );
  });
});
