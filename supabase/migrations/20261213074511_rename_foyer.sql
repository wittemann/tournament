-- The event room is called "Gastronomiebereich", not "Foyer".
-- games.location follows through its foreign key (on update cascade).
update public.halls set name = 'Gastronomiebereich' where name = 'Foyer';

update public.faq
set answer = replace(answer, 'Foyer', 'Gastronomiebereich'),
    tile_detail = replace(tile_detail, 'Foyer', 'Gastronomiebereich')
where answer like '%Foyer%' or tile_detail like '%Foyer%';
