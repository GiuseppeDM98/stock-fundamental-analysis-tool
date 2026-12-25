// The words for lenses that all sit on one side of the analysis's own value, in the page's
// language: two surfaces write them beside the range.
import type { LensSideWords } from "@/lib/format-estimate";
import type { Translations } from "@/lib/i18n/translations";

export const lensSideWords = (t: (key: keyof Translations) => string): LensSideWords => ({
  allAbove: t("lensSideAllAbove"),
  allBelow: t("lensSideAllBelow"),
  above: t("lensSideAbove"),
  below: t("lensSideBelow"),
});
