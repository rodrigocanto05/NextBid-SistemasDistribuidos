-- Liga a replicação síncrona: cada commit espera que pelo menos 1 réplica o grave.
-- Fica para o fim porque durante o init ainda não há réplicas.
alter system set synchronous_standby_names = 'ANY 1 (*)';
