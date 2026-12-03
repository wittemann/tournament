import { describe, expect, it } from 'vitest';
import {
  awaitsPlacement,
  formatBilanz,
  formatDiff,
  formatRecord,
  getTeamOutlook,
  scoresIn,
  teamRecord,
  teamSchedule,
  teamSummaries,
  type OutlookGame,
} from '@/lib/teamOutlook';
import { gameSides, type GameSides } from '@/lib/schedule';
import {
  expectedRanking2025,
  games2025,
  teams2025,
} from '@/lib/fixtures/games2025';
import type { GameLike } from '@/lib/standings';

let nextId = 1;

function g(
  time: string,
  home: string | null,
  away: string | null,
  overrides: Partial<OutlookGame> = {},
): OutlookGame {
  return {
    id: nextId++,
    class: 'Schüler',
    time: `${time}:00`,
    hometeam: home,
    awayteam: away,
    homescore: null,
    awayscore: null,
    scorer: null,
    scorer_class: null,
    eventname: null,
    ...overrides,
  };
}

const noSides = new Map<number, GameSides>();

describe('getTeamOutlook', () => {
  const played = g('09:00', 'A', 'B', { homescore: 5, awayscore: 3 });
  const g1030 = g('10:30', 'C', 'A');
  const duty1115 = g('11:15', 'B', 'C', { scorer: 'A' });
  const g1200 = g('12:00', 'A', 'D');
  const games = [played, g1030, duty1115, g1200];

  it('finds the next game and hides a duty that is neither first nor soon', () => {
    const o = getTeamOutlook(games, noSides, 'A', '09:30');
    expect(o.current).toBeNull();
    expect(o.next).toBe(g1030);
    expect(o.scorerDuty).toBeNull();
    expect(o.done).toBe(false);
  });

  it('at 00:00 (day before the event): first game is next, nothing runs, earlier duty shows', () => {
    const duty0900 = g('09:00', 'B', 'C', { scorer: 'A' });
    const first = g('10:30', 'A', 'D');
    const o = getTeamOutlook([duty0900, first], noSides, 'A', '00:00');
    expect(o.current).toBeNull();
    expect(o.next).toBe(first);
    expect(o.scorerDuty).toBe(duty0900);
    expect(o.beforeFirst).toBe(true);
    expect(o.done).toBe(false);
  });

  it('at 23:59 (day after the event) the team is done', () => {
    expect(getTeamOutlook([played, g1030], noSides, 'A', '23:59').done).toBe(
      true,
    );
  });

  it('shows the duty when it starts within 60 minutes', () => {
    const o = getTeamOutlook(games, noSides, 'A', '10:15');
    expect(o.next).toBe(g1030);
    expect(o.scorerDuty).toBe(duty1115);
  });

  it('shows the duty when it is the next appointment', () => {
    const o = getTeamOutlook([played, duty1115, g1200], noSides, 'A', '09:30');
    expect(o.next).toBe(g1200);
    expect(o.scorerDuty).toBe(duty1115);
  });

  it('reports a running game as current and still finds the next one', () => {
    const o = getTeamOutlook(games, noSides, 'A', '10:40');
    expect(o.current).toBe(g1030);
    expect(o.next).toBe(g1200);
    expect(o.scorerDuty).toBe(duty1115);
  });

  it('a game starting this minute runs, it is not next', () => {
    const o = getTeamOutlook(games, noSides, 'A', '10:30');
    expect(o.current).toBe(g1030);
    expect(o.next).toBe(g1200);
  });

  it('skips a game whose result is missing beyond the running window', () => {
    const o = getTeamOutlook(games, noSides, 'A', '11:01');
    expect(o.current).toBeNull();
    expect(o.next).toBe(g1200);
  });

  it('takes the first game before the event starts', () => {
    const first = g('09:00', 'A', 'B');
    const o = getTeamOutlook([first, g1030], noSides, 'A', '07:00');
    expect(o.next).toBe(first);
  });

  it('is done when no game and no duty is left', () => {
    const o = getTeamOutlook(games, noSides, 'A', '12:31');
    expect(o).toEqual({
      current: null,
      next: null,
      scorerDuty: null,
      done: true,
      beforeFirst: false,
    });
  });

  it('is not done while only a scorer duty is left', () => {
    const o = getTeamOutlook([played, duty1115], noSides, 'A', '09:30');
    expect(o.next).toBeNull();
    expect(o.scorerDuty).toBe(duty1115);
    expect(o.done).toBe(false);
  });

  it('matches the scorer by exact name only (no club prefix)', () => {
    const duty = g('11:00', 'X', 'Y', { scorer: 'Bretten' });
    const o = getTeamOutlook([duty], noSides, 'Bretten 1', '10:30');
    expect(o.scorerDuty).toBeNull();
    expect(getTeamOutlook([duty], noSides, 'Bretten', '10:30').scorerDuty).toBe(
      duty,
    );
  });

  it('keeps a running scorer duty (e.g. the Finale) instead of being done', () => {
    const final = g('18:30', 'X', 'Y', { scorer: 'A' });
    const o = getTeamOutlook([played, final], noSides, 'A', '18:35');
    expect(o.next).toBeNull();
    expect(o.scorerDuty).toBe(final);
    expect(o.done).toBe(false);
  });

  it('drops a duty whose result is missing beyond the running window', () => {
    const final = g('18:30', 'X', 'Y', { scorer: 'A' });
    const o = getTeamOutlook([played, final], noSides, 'A', '19:01');
    expect(o.scorerDuty).toBeNull();
    expect(o.done).toBe(true);
  });

  it('ignores events', () => {
    const event = g('10:00', null, null, { eventname: 'Siegerehrung' });
    const o = getTeamOutlook([event], noSides, 'A', '09:00');
    expect(o.done).toBe(true);
  });

  it('counts a placement game once its side resolves to the team', () => {
    const placement = g('15:00', null, null);
    const sides = new Map<number, GameSides>([
      [
        placement.id,
        {
          home: { team: 'A', ref: 'Seed 1' },
          away: { team: null, ref: 'Seed 4' },
        },
      ],
    ]);
    expect(getTeamOutlook([placement], sides, 'A', '14:00').next).toBe(
      placement,
    );
    expect(getTeamOutlook([placement], noSides, 'A', '14:00').next).toBeNull();
  });
});

describe('teamSchedule', () => {
  it('lists games, scorer duties and the events of its classes in order', () => {
    const conf = g('08:00', null, null, { eventname: 'Konferenz' });
    const tballEvent = g('08:30', null, null, {
      eventname: 'Siegerehrung',
      class: 'T-Ball',
    });
    const game = g('09:00', 'A', 'B');
    const other = g('09:00', 'C', 'D');
    const duty = g('09:30', 'C', 'D', { scorer: 'A' });
    const list = teamSchedule(
      [conf, tballEvent, game, other, duty],
      noSides,
      'A',
    );
    expect(list).toEqual([
      { kind: 'event', game: conf },
      { kind: 'game', game },
      { kind: 'scorer', game: duty },
    ]);
  });
});

describe('scorer roles', () => {
  const placement = () =>
    g('12:00', null, null, { class: 'T-Ball', scorer: null });
  const home = { team: 'X', ref: 'Seed 1' };
  const away = { team: 'Y', ref: 'Seed 2' };
  const sidesFor = (game: OutlookGame, scorerTeam: string | null) =>
    new Map<number, GameSides>([
      [
        game.id,
        {
          home,
          away,
          scorer: { team: scorerTeam, ref: 'Verlierer Platz 3' },
        },
      ],
    ]);

  it('a resolved role makes the team the scorer, in the game class only', () => {
    const game = placement();
    const s = sidesFor(game, 'Bretten').get(game.id);
    expect(scoresIn(game, s, 'Bretten')).toBe(true);
    expect(scoresIn(game, s, { name: 'Bretten', cls: 'T-Ball' })).toBe(true);
    expect(scoresIn(game, s, { name: 'Bretten', cls: 'Schüler' })).toBe(false);
    expect(scoresIn(game, s, 'Other')).toBe(false);
  });

  it('an unresolved role matches nobody', () => {
    const game = placement();
    const s = sidesFor(game, null).get(game.id);
    expect(scoresIn(game, s, 'Bretten')).toBe(false);
    expect(scoresIn(game, s, 'Verlierer Platz 3')).toBe(false);
  });

  it('a fixed scorer works as before, with or without sides', () => {
    const game = g('12:00', 'X', 'Y', { scorer: 'Bretten' });
    expect(scoresIn(game, undefined, 'Bretten')).toBe(true);
    expect(
      scoresIn(
        game,
        { home: { team: 'X', ref: null }, away: { team: 'Y', ref: null } },
        'Bretten',
      ),
    ).toBe(true);
  });

  it('teamSchedule lists a resolved duty and leaves out an unresolved one', () => {
    const game = placement();
    const event = g('13:00', null, null, {
      class: 'T-Ball',
      eventname: 'Siegerehrung',
    });
    expect(
      teamSchedule([game, event], sidesFor(game, 'Bretten'), 'Bretten'),
    ).toEqual([
      { kind: 'scorer', game },
      { kind: 'event', game: event },
    ]);
    expect(
      teamSchedule([game, event], sidesFor(game, null), 'Bretten'),
    ).toEqual([]);
  });

  it('teamOutlook shows a resolved duty and is done without an unresolved one', () => {
    const game = placement();
    const resolved = getTeamOutlook(
      [game],
      sidesFor(game, 'Bretten'),
      'Bretten',
      '11:50',
    );
    expect(resolved.scorerDuty).toBe(game);
    expect(resolved.done).toBe(false);
    const open = getTeamOutlook(
      [game],
      sidesFor(game, null),
      'Bretten',
      '11:50',
    );
    expect(open.scorerDuty).toBeNull();
    expect(open.done).toBe(true);
  });
});

describe('a T-Ball scorer role on a Jugend game', () => {
  const teams = ['T1', 'T2', 'T3', 'J1', 'J2'].map((name) => ({
    name,
    class: name[0] === 'T' ? ('T-Ball' as const) : ('Jugend' as const),
    group_name: 'A',
  }));
  type Row = OutlookGame &
    Omit<GameLike, 'class' | 'hometeam' | 'awayteam'> & {
      scorer_ref?: string | null;
    };
  const row = (
    id: number,
    time: string,
    cls: 'T-Ball' | 'Jugend',
    overrides: Partial<Row> = {},
  ): Row => ({
    ...g(time, null, null, { id, class: cls }),
    stage: null,
    number: null,
    home_ref: null,
    away_ref: null,
    label: null,
    ...overrides,
  });
  const group = (
    id: number,
    cls: 'T-Ball' | 'Jugend',
    home: string,
    away: string,
  ) =>
    row(id, '09:00', cls, {
      stage: 'group',
      number: id,
      hometeam: home,
      awayteam: away,
      homescore: 5,
      awayscore: 1,
    });
  const games = [
    group(1, 'T-Ball', 'T1', 'T2'),
    group(2, 'T-Ball', 'T2', 'T3'),
    group(3, 'T-Ball', 'T1', 'T3'),
    group(4, 'Jugend', 'J1', 'J2'),
    row(5, '12:15', 'Jugend', {
      stage: 'placement',
      number: 5,
      label: 'Finale',
      home_ref: 'seed:1',
      away_ref: 'seed:2',
      scorer_ref: 'group:A:3',
      scorer_class: 'T-Ball',
    }),
    row(6, '13:00', 'T-Ball', { eventname: 'Siegerehrung' }),
    row(7, '13:00', 'Jugend', { eventname: 'Siegerehrung' }),
  ];
  const sides = gameSides(games, teams);
  const duty = games[4];

  it('makes the resolved team the scorer, in the T-Ball class', () => {
    expect(sides.get(5)?.scorer?.team).toBe('T3');
    expect(scoresIn(duty, sides.get(5), { name: 'T3', cls: 'T-Ball' })).toBe(
      true,
    );
    expect(scoresIn(duty, sides.get(5), { name: 'T3', cls: 'Jugend' })).toBe(
      false,
    );
  });

  it('lists the duty with the T-Ball events only', () => {
    expect(
      teamSchedule(games, sides, { name: 'T3', cls: 'T-Ball' }).map(
        (e) => `${e.kind}:${e.game.id}`,
      ),
    ).toEqual(['game:2', 'game:3', 'scorer:5', 'event:6']);
  });

  it('shows the duty on the Mein Team card', () => {
    const outlook = getTeamOutlook(
      games,
      sides,
      { name: 'T3', cls: 'T-Ball' },
      '12:00',
    );
    expect(outlook.scorerDuty).toBe(duty);
  });
});

describe('teamSchedule scorer classes', () => {
  it("a T-Ball team scoring a Schüler game doesn't pull in Schüler events", () => {
    const schuelerEvent = g('19:00', null, null, { eventname: 'Siegerehrung' });
    const tballEvent = g('13:30', null, null, {
      eventname: 'Siegerehrung',
      class: 'T-Ball',
    });
    const tballGame = g('10:00', 'Bretten', 'Z', { class: 'T-Ball' });
    const duty = g('18:30', 'X', 'Y', {
      scorer: 'Bretten',
      scorer_class: 'T-Ball',
    });
    const list = teamSchedule(
      [tballGame, tballEvent, duty, schuelerEvent],
      noSides,
      'Bretten',
    );
    expect(list.map((e) => e.kind)).toEqual(['game', 'event', 'scorer']);
    expect(list[1].game).toBe(tballEvent);
  });
});

describe('teamRecord / formatRecord', () => {
  const games = games2025 as GameLike[];

  it('counts group and placement games (2025: Bretten 2)', () => {
    const r = teamRecord(games, teams2025, 'Bretten 2');
    expect(formatRecord(r)).toBe('0 S · 6 N');
  });

  it('matches the card Bilanz (teamSummaries) for Stuttgart 1 T-Ball', () => {
    const sel = { name: 'Stuttgart 1', cls: 'T-Ball' as const };
    const [summary] = teamSummaries(games, teams2025, sel);
    const r = teamRecord(games, teams2025, sel);
    expect(r).toEqual(summary.record);
    expect(formatBilanz(r)).toBe('2–2');
    expect(formatRecord(r)).toBe('2 S · 2 N');
  });

  it('includes placement games with a result', () => {
    // Mannheim's group table row is 4–0; its placement games with a result
    // add one win and one loss, as on the card.
    const r = teamRecord(games, teams2025, 'Mannheim');
    expect(r).toEqual({ wins: 5, losses: 1, ties: 0 });
  });

  it('counts only the given class', () => {
    expect(teamRecord(games, teams2025, 'Mannheim', 'T-Ball')).toEqual({
      wins: 0,
      losses: 0,
      ties: 0,
    });
    expect(teamRecord(games, teams2025, 'Mannheim', 'Schüler').wins).toBe(5);
  });

  it('adds ties only when there are any', () => {
    expect(formatRecord({ wins: 1, losses: 1, ties: 0 })).toBe('1 S · 1 N');
    expect(formatRecord({ wins: 2, losses: 0, ties: 1 })).toBe(
      '2 S · 0 N · 1 U',
    );
  });

  it('is zero for an unknown team', () => {
    expect(teamRecord(games, teams2025, 'Nobody')).toEqual({
      wins: 0,
      losses: 0,
      ties: 0,
    });
  });
});

describe('with the 2025 fixture', () => {
  const games = games2025.map((game, i) => ({ ...game, id: i + 1 }));
  const sides = gameSides(games, teams2025);

  it('Bretten 2 at 14:18: next game 14:30, scorer duty 15:00 within the hour', () => {
    const open = games.map((game) =>
      game.time >= '14:30'
        ? { ...game, homescore: null, awayscore: null }
        : game,
    );
    const o = getTeamOutlook(open, sides, 'Bretten 2', '14:18');
    expect(o.next?.time).toBe('14:30:00');
    expect(o.scorerDuty?.time).toBe('15:00:00');
  });
});

describe('beforeFirst', () => {
  const first = g('10:30', 'A', 'B');
  const later = g('12:00', 'C', 'A');

  it('is true while every game of the team is still ahead', () => {
    const o = getTeamOutlook([first, later], noSides, 'A', '09:00');
    expect(o.beforeFirst).toBe(true);
    expect(o.next).toBe(first);
  });

  it('is false once a game runs, has a result, or the team has no game', () => {
    expect(
      getTeamOutlook([first, later], noSides, 'A', '10:30').beforeFirst,
    ).toBe(false);
    const played = g('09:00', 'A', 'B', { homescore: 1, awayscore: 0 });
    expect(
      getTeamOutlook([played, later], noSides, 'A', '09:30').beforeFirst,
    ).toBe(false);
    expect(getTeamOutlook([first], noSides, 'Z', '09:00').beforeFirst).toBe(
      false,
    );
  });
});

describe('teamSummaries', () => {
  const games = games2025 as GameLike[];

  it('takes the final place from the placement games (2025)', () => {
    for (const cls of ['Schüler', 'T-Ball'] as const) {
      expectedRanking2025[cls].forEach((team, i) => {
        const s = teamSummaries(games, teams2025, team).find(
          (x) => x.cls === cls,
        );
        expect(s?.place).toEqual({ value: i + 1, kind: 'final' });
      });
    }
  });

  it('counts group and placement games (Bretten 2: 0-6, -74 - 32)', () => {
    const [s] = teamSummaries(games, teams2025, 'Bretten 2');
    expect(s.record).toEqual({ wins: 0, losses: 6, ties: 0 });
    expect(s.diff).toBe(-106);
  });

  it('counts a tie and a placement win by resolved side', () => {
    const t = [
      { name: 'A', class: 'Schüler' as const, group_name: 'X' },
      { name: 'B', class: 'Schüler' as const, group_name: 'X' },
    ];
    const base = {
      class: 'Schüler' as const,
      label: null,
      home_ref: null,
      away_ref: null,
    };
    const gs = [
      {
        ...base,
        stage: 'group' as const,
        number: 1,
        hometeam: 'A',
        awayteam: 'B',
        homescore: 3,
        awayscore: 3,
      },
      {
        ...base,
        stage: 'group' as const,
        number: 2,
        hometeam: 'B',
        awayteam: 'A',
        homescore: 1,
        awayscore: 5,
      },
      {
        ...base,
        stage: 'placement' as const,
        number: 3,
        hometeam: null,
        awayteam: null,
        home_ref: 'seed:1',
        away_ref: 'seed:2',
        homescore: 2,
        awayscore: 6,
      },
    ];
    const [a] = teamSummaries(gs, t, 'A');
    expect(a.record).toEqual({ wins: 1, losses: 1, ties: 1 });
    expect(a.diff).toBe(0 + 4 - 4);
  });

  it('falls back to the group place without placement results', () => {
    const groupOnly = games.filter((x) => x.stage === 'group');
    const [s] = teamSummaries(groupOnly, teams2025, 'Mannheim');
    expect(s.place).toEqual({ value: 1, kind: 'group' });
  });

  it('returns one summary per class for a name used in several classes', () => {
    const names = teams2025
      .filter((t) => t.class === 'T-Ball')
      .map((t) => t.name);
    const shared = names.find((n) =>
      teams2025.some((t) => t.name === n && t.class === 'Schüler'),
    );
    expect(shared).toBeDefined();
    expect(teamSummaries(games, teams2025, shared!)).toHaveLength(2);
  });

  it('is empty for an unknown team', () => {
    expect(teamSummaries(games, teams2025, 'Nobody')).toEqual([]);
  });
});

describe('formatBilanz / formatDiff', () => {
  it('formats the design tiles', () => {
    expect(formatBilanz({ wins: 2, losses: 3, ties: 0 })).toBe('2–3');
    expect(formatBilanz({ wins: 2, losses: 3, ties: 1 })).toBe('2–3–1');
    expect(formatDiff(-19)).toBe('\u221219');
    expect(formatDiff(5)).toBe('+5');
    expect(formatDiff(0)).toBe('0');
  });
});

describe('awaitsPlacement', () => {
  const games = games2025 as GameLike[];

  it('is false when the 2025 placement games are all resolved', () => {
    expect(awaitsPlacement(games, teams2025, 'Bretten 2')).toBe(false);
  });

  it('is true when the group stage is done but seed refs are unresolved', () => {
    // Group B of Schüler has one game without result: seeds wait for it.
    const groupB = games.find(
      (x) =>
        x.class === 'Schüler' && x.stage === 'group' && x.hometeam !== null,
    );
    const open = games.map((x) =>
      x === groupB ? { ...x, homescore: null, awayscore: null } : x,
    );
    const noPlacementResults = open.map((x) =>
      x.stage === 'placement' ? { ...x, homescore: null, awayscore: null } : x,
    );
    expect(awaitsPlacement(noPlacementResults, teams2025, 'Bretten 2')).toBe(
      true,
    );
  });

  it('is false for an unknown team', () => {
    expect(awaitsPlacement(games, teams2025, 'Nobody')).toBe(false);
  });

  describe('with an unresolved scorer role', () => {
    const base = {
      class: 'T-Ball' as const,
      label: null,
      home_ref: null,
      away_ref: null,
    };
    const group = (
      number: number,
      hometeam: string,
      awayteam: string,
      homescore: number | null = 5,
      awayscore: number | null = 1,
    ) => ({
      ...base,
      stage: 'group',
      number,
      hometeam,
      awayteam,
      homescore,
      awayscore,
    });
    const teams = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'C3'].map((name) => ({
      name,
      class: 'T-Ball' as const,
      group_name: name[0],
    }));
    const finale = (
      homescore: number | null = null,
      awayscore = homescore,
    ) => ({
      ...base,
      stage: 'placement',
      number: 6,
      label: 'Finale',
      hometeam: null,
      awayteam: null,
      home_ref: 'group:A:1',
      away_ref: 'group:B:1',
      homescore,
      awayscore,
      scorer_ref: 'group:C:3',
    });
    // Groups A and B are done, so both sides of the Finale are known; C1 has
    // played all its games, but group C is still open.
    const played = [
      group(1, 'A1', 'A2'),
      group(2, 'B1', 'B2'),
      group(3, 'C1', 'C2'),
      group(4, 'C1', 'C3'),
    ];
    const open = group(5, 'C2', 'C3', null, null);

    it('is true for a team that could still get the duty', () => {
      expect(awaitsPlacement([...played, open, finale()], teams, 'C1')).toBe(
        true,
      );
    });

    it('is false once the role is resolved', () => {
      const games = [...played, group(5, 'C2', 'C3'), finale()];
      expect(awaitsPlacement(games, teams, 'C1')).toBe(false);
    });

    it('is false for a team that already has its final place', () => {
      const games = [...played, open, finale(5, 1)];
      expect(awaitsPlacement(games, teams, 'A1')).toBe(false);
    });

    it('is false for everyone once the game was played with the role still open', () => {
      const games = [...played, open, finale(5, 1)];
      expect(awaitsPlacement(games, teams, 'C1')).toBe(false);
    });

    it('counts a T-Ball role on a Jugend game in the T-Ball class', () => {
      const jugend = {
        ...finale(),
        class: 'Jugend' as const,
        number: 7,
        scorer_class: 'T-Ball' as const,
      };
      expect(awaitsPlacement([...played, open, jugend], teams, 'C1')).toBe(
        true,
      );
      const done = [...played, group(5, 'C2', 'C3'), jugend];
      expect(awaitsPlacement(done, teams, 'C1')).toBe(false);
    });
  });

  it('is false once the team has its final place, even with open semifinals', () => {
    const openSemis = games.map((x) =>
      x.label?.startsWith('Halbfinale') || x.label === 'Finale'
        ? { ...x, homescore: null, awayscore: null }
        : x,
    );
    expect(awaitsPlacement(openSemis, teams2025, 'Bretten 2')).toBe(false);
  });
});

describe('class-aware selection', () => {
  const schueler = g('09:00', 'Stuttgart 1', 'B', { class: 'Schüler' });
  const tball = g('10:00', 'Stuttgart 1', 'C', { class: 'T-Ball' });
  const duty = g('11:00', 'X', 'Y', {
    class: 'Schüler',
    scorer: 'Stuttgart 1',
    scorer_class: 'T-Ball',
  });
  const games = [schueler, tball, duty];
  const gamesOf = (team: Parameters<typeof teamSchedule>[2]) =>
    teamSchedule(games, noSides, team).map((e) => `${e.kind}:${e.game.id}`);

  it('follows only the selected class', () => {
    expect(gamesOf({ name: 'Stuttgart 1', cls: 'T-Ball' })).toEqual([
      `game:${tball.id}`,
      `scorer:${duty.id}`,
    ]);
    expect(gamesOf({ name: 'Stuttgart 1', cls: 'Schüler' })).toEqual([
      `game:${schueler.id}`,
    ]);
  });

  it('keeps matching every class for a legacy selection', () => {
    expect(gamesOf({ name: 'Stuttgart 1', cls: null })).toEqual(
      gamesOf('Stuttgart 1'),
    );
    expect(gamesOf('Stuttgart 1')).toHaveLength(3);
  });

  it('limits the outlook to the selected class', () => {
    const o = getTeamOutlook(
      games,
      noSides,
      { name: 'Stuttgart 1', cls: 'Schüler' },
      '08:00',
    );
    expect(o.next).toBe(schueler);
    expect(o.scorerDuty).toBeNull();
  });

  it('counts the record per class', () => {
    const teams = [
      { name: 'Stuttgart 1', class: 'Schüler', group_name: 'A' },
      { name: 'B', class: 'Schüler', group_name: 'A' },
      { name: 'Stuttgart 1', class: 'T-Ball', group_name: 'A' },
      { name: 'C', class: 'T-Ball', group_name: 'A' },
    ] as const;
    const played = (home: string, cls: 'Schüler' | 'T-Ball', n: number) => ({
      id: n,
      class: cls,
      stage: 'group' as const,
      number: n,
      hometeam: home,
      awayteam: home === 'Stuttgart 1' ? (cls === 'T-Ball' ? 'C' : 'B') : null,
      homescore: 5,
      awayscore: 1,
      home_ref: null,
      away_ref: null,
      label: null,
    });
    const gs = [
      played('Stuttgart 1', 'Schüler', 1),
      played('Stuttgart 1', 'T-Ball', 2),
    ];
    const tb = { name: 'Stuttgart 1', cls: 'T-Ball' as const };
    expect(teamRecord(gs, [...teams], tb).wins).toBe(1);
    expect(teamRecord(gs, [...teams], 'Stuttgart 1').wins).toBe(2);
    expect(teamSummaries(gs, [...teams], tb).map((s) => s.cls)).toEqual([
      'T-Ball',
    ]);
    expect(teamSummaries(gs, [...teams], 'Stuttgart 1')).toHaveLength(2);
  });
});

describe('a team with a bye in the placement games', () => {
  const base = { class: 'Schüler' as const, label: null, scorer_ref: null };
  const grp = (number: number, hometeam: string, awayteam: string) => ({
    ...base,
    stage: 'group',
    number,
    hometeam,
    awayteam,
    homescore: 5,
    awayscore: 1,
    home_ref: null,
    away_ref: null,
  });
  const ko = (number: number, home_ref: string, away_ref: string) => ({
    ...base,
    stage: 'placement',
    number,
    hometeam: null,
    awayteam: null,
    homescore: null as number | null,
    awayscore: null as number | null,
    home_ref,
    away_ref,
  });
  const teams = ['A1', 'A2', 'A3', 'B1', 'B2'].map((name) => ({
    name,
    class: 'Schüler' as const,
    group_name: name[0],
  }));
  const groups = [
    grp(1, 'A1', 'A2'),
    grp(2, 'A1', 'A3'),
    grp(3, 'A2', 'A3'),
    grp(4, 'B1', 'B2'),
  ];
  const games = [
    ...groups,
    ko(5, 'seed:1', 'seed:2'),
    ko(6, 'seed:3', 'seed:4'),
  ];

  it('does not await a placement once the seeds are known and has the last place', () => {
    expect(awaitsPlacement(games, teams, 'A3')).toBe(false);
    const s = teamSummaries(games as GameLike[], teams, 'A3')[0];
    expect(s.place).toEqual({ value: 5, kind: 'final' });
  });
});
