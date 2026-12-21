import type { CardGame } from "./games";

/** Which "your answer" wording fits the game: tapped answers were not typed, spoken ones were said. */
export function yourAnswerLabel<L extends { youTyped: string; youChose: string; youSaid: string }>(game: CardGame, labels: L): string {
  if (game === "choice" || game === "gender") return labels.youChose;
  if (game === "speak") return labels.youSaid;
  return labels.youTyped;
}
