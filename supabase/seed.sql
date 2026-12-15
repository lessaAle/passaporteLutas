-- =====================================================================
-- Seed: modalidades
-- Muay thai ativo agora; MMA e jiu-jitsu já cadastrados como inativos
-- para lembrar que o modelo precisa servir a todos.
-- =====================================================================

insert into public.modalities (id, name, active, config) values
('muay_thai', 'Muay Thai', true, '{
  "levels": {
    "amador":  { "rounds": 3, "round_minutes": 2, "equipamento": ["capacete", "caneleira", "cotoveleira", "protetor_bucal", "coquilha"] },
    "semipro": { "rounds": 3, "round_minutes": 3, "equipamento": ["caneleira", "protetor_bucal", "coquilha"] },
    "pro":     { "rounds": 5, "round_minutes": 3, "equipamento": ["protetor_bucal", "coquilha"] }
  },
  "nota": "Valores sugeridos. Cada evento pode sobrescrever regras em events.requirements."
}'::jsonb),
('mma',       'MMA',       false, '{}'::jsonb),
('jiu_jitsu', 'Jiu-Jitsu', false, '{}'::jsonb);

-- Métodos de vitória — muay thai
insert into public.victory_methods (modality_id, id, label, sort_order) values
('muay_thai', 'ko',                  'Nocaute (KO)',                     1),
('muay_thai', 'tko',                 'Nocaute técnico (TKO)',            2),
('muay_thai', 'decisao_unanime',     'Decisão unânime',                  3),
('muay_thai', 'decisao_dividida',    'Decisão dividida',                 4),
('muay_thai', 'decisao_majoritaria', 'Decisão majoritária',              5),
('muay_thai', 'interrupcao_medica',  'Interrupção médica',               6),
('muay_thai', 'abandono',            'Abandono / jogou a toalha',        7),
('muay_thai', 'desqualificacao',     'Desqualificação',                  8),
('muay_thai', 'wo',                  'W.O.',                             9);

-- Categorias de peso — muay thai, regra "pro_libras"
-- Limites no estilo profissional (libras convertidas para kg).
-- EXEMPLO: revise conforme a federação/evento. Outras regras (amadoras,
-- de federação ou do próprio evento) entram com outro valor em "ruleset".
insert into public.weight_classes (modality_id, ruleset, name, min_kg, max_kg, sort_order) values
('muay_thai', 'pro_libras', 'Peso Mínimo (105 lb)',     null,  47.63,  1),
('muay_thai', 'pro_libras', 'Mosca-Ligeiro (108 lb)',  47.63,  48.99,  2),
('muay_thai', 'pro_libras', 'Mosca (112 lb)',          48.99,  50.80,  3),
('muay_thai', 'pro_libras', 'Supermosca (115 lb)',     50.80,  52.16,  4),
('muay_thai', 'pro_libras', 'Galo (118 lb)',           52.16,  53.52,  5),
('muay_thai', 'pro_libras', 'Supergalo (122 lb)',      53.52,  55.34,  6),
('muay_thai', 'pro_libras', 'Pena (126 lb)',           55.34,  57.15,  7),
('muay_thai', 'pro_libras', 'Superpena (130 lb)',      57.15,  58.97,  8),
('muay_thai', 'pro_libras', 'Leve (135 lb)',           58.97,  61.23,  9),
('muay_thai', 'pro_libras', 'Superleve (140 lb)',      61.23,  63.50, 10),
('muay_thai', 'pro_libras', 'Meio-Médio (147 lb)',     63.50,  66.68, 11),
('muay_thai', 'pro_libras', 'Superwelter (154 lb)',    66.68,  69.85, 12),
('muay_thai', 'pro_libras', 'Médio (160 lb)',          69.85,  72.57, 13),
('muay_thai', 'pro_libras', 'Supermédio (168 lb)',     72.57,  76.20, 14),
('muay_thai', 'pro_libras', 'Meio-Pesado (175 lb)',    76.20,  79.38, 15),
('muay_thai', 'pro_libras', 'Cruzador (200 lb)',       79.38,  90.72, 16),
('muay_thai', 'pro_libras', 'Pesado (+200 lb)',        90.72,   null, 17);

-- Graduações (kruang/prajied) ficam vazias de propósito:
-- o sistema de cores muda de uma associação para outra.
-- Cadastre aqui quando definir qual(is) seguir.
