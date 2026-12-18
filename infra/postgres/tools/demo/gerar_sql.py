# Gera a migração 005 com os leilões de demonstração.
# Uso: python3 gerar_sql.py > ../../migrations/005_leiloes_demo.sql
from leiloes import FIM, LEILOES


def q(v):
    return 'null' if v is None else "'" + str(v).replace("'", "''") + "'"


print("""-- 005: leilões de demonstração para a apresentação final (10 produtos e 6 serviços).
-- Gerado por infra/postgres/tools/demo/gerar_sql.py; as imagens estão em infra/seed-uploads/demo/.
-- Todos terminam a 5 de janeiro de 2027 (hora de Lisboa). Não cria nada repetido:
-- um leilão com o mesmo título e o mesmo vendedor é saltado.
""")
for i, l in enumerate(LEILOES):
    n_img = 3 if l['tipo'] == 'product' else 2
    imgs = ', '.join(f"({q(f'uploads/seed/demo/{l['slug']}-{k}.jpg')}, {'true' if k == 1 else 'false'})" for k in range(1, n_img + 1))
    attrs = ', '.join(f'({q(a)}, {q(v)})' for a, v in l['atributos'])
    print(f"""-- {l['titulo']}
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select {q(l['titulo'])},
           {q(l['descricao'])},
           c.cat_id, u.usr_id, {q(l['tipo'])}, {q(l['condicao'])}, {l['preco']},
           {q(l['local'])}, {l['lat']}, {l['lng']}, 'active',
           timestamp '{FIM} {l['hora']}' at time zone 'Europe/Lisbon',
           now() - interval '{6 + i * 5} hours'
      from category c, users u
     where c.cat_name = {q(l['cat'])} and u.usr_email = {q(l['vendedor'])}
       and not exists (select 1 from product p where p.prd_name = {q(l['titulo'])} and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values {imgs}) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values {attrs}) as a (nome, valor);
""")
