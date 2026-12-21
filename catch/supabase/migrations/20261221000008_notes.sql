-- P4-2 : une note interne n'appuie un lien qu'une seule fois (pas de doublon si la note est revérifiée).
create unique index evidences_once_per_note on evidences (relationship_id, internal_note_id) where internal_note_id is not null;
