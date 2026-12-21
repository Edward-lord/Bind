-- T3 · Vue company_status : classement et couleur de carte, calculés, jamais saisis (Backend Schema).
-- « Client CAT » = compte de type Customer. Les règles « contrat signé » et « affaire gagnée < 3 ans »
-- demandent des données absentes du schéma : à ajouter avec l'import (phase 2).
-- Les liens écartés (review = 'rejected') sont ignorés.
create view company_status with (security_invoker = true) as
with flags as (
  select
    c.id as company_id,
    c.name,
    c.is_target,
    coalesce(lower(a.account_type) = 'customer', false) as is_cat_client,
    exists (
      select 1 from relationships r
      where r.company_id = c.id and r.review <> 'rejected'
    ) as has_competitor_link
  from companies c
  left join accounts a on a.id = c.account_id
)
select
  company_id, name, is_cat_client, has_competitor_link, is_target,
  case
    when is_cat_client and not has_competitor_link then 'client_cat'
    when is_cat_client and has_competitor_link then 'client_commun'
    when has_competitor_link and is_target then 'pas_encore_chez_nous'
    when has_competitor_link and not is_target then 'client_concurrent_hors_cible'
    when is_target then 'cible'
    else 'non_classe'
  end as classification,
  case
    when is_cat_client and not has_competitor_link then '#7f8c5e'
    when is_cat_client and has_competitor_link then '#df680f'
    when is_target then '#19558c'
    when has_competitor_link then '#a54c45'
  end as map_color
from flags;
