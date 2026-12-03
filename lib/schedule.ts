/**
 * Schedule display helpers for placement games (ADR-0006): German labels for
 * placeholder refs and the resolved team per game side.
 */
import {
  type GameClass,
  type GameLike,
  type TeamLike,
  parseRef,
  resolveGame,
  resolveRef,
  standingsContext,
} from './standings';

/** Abbreviations for referenced game labels: "Halbfinale 2" → "HF 2". */
const LABEL_ABBREVIATIONS: [RegExp, string][] = [
  [/^Halbfinale\b/, 'HF'],
  [/^Viertelfinale\b/, 'VF'],
];

export function shortLabel(label: string): string {
  for (const [pattern, short] of LABEL_ABBREVIATIONS) {
    if (pattern.test(label)) return label.replace(pattern, short);
  }
  return label;
}

/**
 * Short German label for a placeholder ref, shown while it is unresolved and
 * as a small hint next to the resolved team.
 *
 *   seed:1      → "Seed 1"
 *   group:A:5   → "5. Gruppe A"
 *   winner:44   → "Sieger HF 2"        (game 44 has label "Halbfinale 2")
 *   winner:44   → "Sieger Spiel 44"    (game 44 has no label)
 *   loser:45    → "Verlierer Platz 5/6"
 *
 * winner:/loser: use the referenced game's label when `labelOf` knows one
 * (Halbfinale/Viertelfinale abbreviated to HF/VF, other labels as they are),
 * else its `games.number`. Invalid refs are returned unchanged so data errors
 * stay visible instead of rendering blank.
 */
export function refLabel(
  ref: string,
  labelOf: (number: number) => string | null | undefined = () => null,
): string {
  const p = parseRef(ref);
  if (!p) return ref;
  switch (p.kind) {
    case 'seed':
      return `Seed ${p.n}`;
    case 'group':
      return `${p.n}. Gruppe ${p.group}`;
    case 'winner':
    case 'loser': {
      const label = labelOf(p.number)?.trim();
      const game = label ? shortLabel(label) : `Spiel ${p.number}`;
      return `${p.kind === 'winner' ? 'Sieger' : 'Verlierer'} ${game}`;
    }
  }
}

export interface Side {
  /** Stored team (group games) or resolved team (placement games), if known. */
  team: string | null;
  /** Placeholder label of a placement game side, null for group games. */
  ref: string | null;
}

export interface GameSides {
  home: Side;
  away: Side;
  /**
   * Only on a game that names its scorer by role (`scorer_ref`), which means
   * a team of `scorer_class`, or of the game's own class when that is null. A
   * role of another class names it in its placeholder ("3. Gruppe A
   * (T-Ball)"). A fixed `scorer` stays on the game.
   */
  scorer?: Side;
}

type ScheduleGame = GameLike & {
  id: number;
  scorer_ref?: string | null;
  scorer_class?: GameClass | null;
};

/**
 * Both sides of every game, keyed by game id. Placement games are resolved
 * per class through the standings context, like a scorer role (in the
 * scorer's class); other games keep their stored team names.
 */
export function gameSides(
  games: ScheduleGame[],
  teams: TeamLike[],
): Map<number, GameSides> {
  const contexts = new Map<GameClass, ReturnType<typeof standingsContext>>();
  const contextOf = (cls: GameClass) => {
    let ctx = contexts.get(cls);
    if (!ctx) {
      ctx = standingsContext(games, teams, cls);
      contexts.set(cls, ctx);
    }
    return ctx;
  };
  const result = new Map<number, GameSides>();
  for (const game of games) {
    if (game.stage !== 'placement') {
      result.set(game.id, {
        home: { team: game.hometeam, ref: null },
        away: { team: game.awayteam, ref: null },
      });
      continue;
    }
    const ctx = contextOf(game.class);
    const { home, away } = resolveGame(game, ctx);
    const labelOf = (n: number) => ctx.byNumber.get(n)?.label;
    result.set(game.id, {
      home: {
        team: home ?? game.hometeam,
        ref: game.home_ref ? refLabel(game.home_ref, labelOf) : null,
      },
      away: {
        team: away ?? game.awayteam,
        ref: game.away_ref ? refLabel(game.away_ref, labelOf) : null,
      },
      ...(game.scorer_ref && {
        scorer: scorerSide(
          game.scorer_ref,
          game.scorer_class ?? game.class,
          game.class,
          contextOf,
        ),
      }),
    });
  }
  return result;
}

/** A scorer role resolved in its class; the placeholder names a foreign class. */
function scorerSide(
  ref: string,
  cls: GameClass,
  gameClass: GameClass,
  contextOf: (cls: GameClass) => ReturnType<typeof standingsContext>,
): Side {
  const ctx = contextOf(cls);
  const label = refLabel(ref, (n) => ctx.byNumber.get(n)?.label);
  return {
    team: resolveRef(ref, ctx),
    ref: cls === gameClass ? label : `${label} (${cls})`,
  };
}

type PlayingGame = Pick<GameLike, 'class' | 'hometeam' | 'awayteam'> & {
  scorer: string | null;
  scorer_class: GameClass | null;
};

/**
 * Teams (name and class) for the team filter: teams from the `teams` table
 * that appear in at least one game (as home, away or fixed scorer; a scorer
 * role names nobody until it resolves). Teams without any game (registered,
 * not scheduled yet) are left out, as they would only give an empty list. See lib/teamSelection.ts for the select options.
 */
export function playingTeams(
  teams: TeamLike[],
  games: PlayingGame[],
): { name: string; cls: GameClass }[] {
  const used = new Set<string>();
  for (const game of games) {
    if (game.hometeam) used.add(`${game.class}|${game.hometeam}`);
    if (game.awayteam) used.add(`${game.class}|${game.awayteam}`);
    if (game.scorer)
      used.add(`${game.scorer_class ?? game.class}|${game.scorer}`);
  }
  return teams
    .filter((t) => used.has(`${t.class}|${t.name}`))
    .map((t) => ({ name: t.name, cls: t.class }));
}
