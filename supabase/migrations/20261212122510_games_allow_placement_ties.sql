-- Games for a place ("Platz ...") may end tied when the schedule runs late
-- (decided on the event day, 2026-12-12). Semifinals and finals still need a
-- winner: later games depend on it.
alter table public.games
  drop constraint games_placement_no_tie_check,
  add constraint games_placement_no_tie_check check (
    stage is distinct from 'placement' or homescore is null or awayscore is null
    or homescore <> awayscore or label like 'Platz%'
  );
