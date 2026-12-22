-- Ahorros: nuevo tipo de cuenta "reserva_ahorro". El dinero solo entra y sale por
-- traspasos entre cuentas propias (la app aplica esa regla). El tipo "ahorro" sigue
-- siendo la cuenta bancaria de uso diario.
--
-- Aplicar ANTES de publicar la versión de la app que permite crear estas cuentas:
-- con la restricción anterior, guardar una cuenta de Ahorros falla.

alter table public.accounts drop constraint if exists accounts_account_type_check;
alter table public.accounts add constraint accounts_account_type_check
  check (account_type in ('efectivo', 'ahorro', 'banco', 'billetera_digital', 'tarjeta_credito', 'reserva_ahorro'));
