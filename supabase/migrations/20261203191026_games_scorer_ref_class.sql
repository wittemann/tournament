-- A scorer role can name a team of another class (TODO section 11): with 7
-- Jugend teams, the Jugend semifinals, Finale and Platz 3 are scored by T-Ball
-- placement roles (group:A:3, winner:<T-Ball game>), because only one Jugend
-- team is free in those slots.
--
-- Decisions:
--   * scorer_class may now be set together with scorer_ref: it is the class
--     the role resolves in (seed/group places and winner:/loser: numbers of
--     that class; game numbers are global). scorer_class NULL with a
--     scorer_ref still means the game's own class, so existing rows keep
--     their meaning.
--   * A fixed scorer still needs its class, and scorer_class alone (no scorer,
--     no role) stays invalid. games_scorer_or_ref_check (never both) and the
--     FK (scorer, scorer_class) -> teams are unchanged; the FK is MATCH
--     SIMPLE, so a role row with scorer NULL is not checked against teams.
--   * Whether the role exists in that class is not checked in SQL (a ref is
--     text); the schedule checker does that.
alter table public.games
  drop constraint games_scorer_pair_check,
  add constraint games_scorer_pair_check check (
    (scorer is null or scorer_class is not null)
    and (scorer_class is null or scorer is not null or scorer_ref is not null)
  );

comment on column public.games.scorer_class is 'Class of the scorer: of the fixed scorer team (required with scorer), or the class a scorer_ref resolves in (NULL = the game''s class)';

comment on column public.games.scorer_ref is 'Scorer by role on a placement game (seed:<n>, group:<G>:<n>, winner:<number>, loser:<number>), a team of scorer_class or, when that is NULL, of the game''s class; resolved in the app';
