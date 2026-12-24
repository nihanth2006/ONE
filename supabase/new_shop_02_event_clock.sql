-- Shop Owner role · migration 02: request-history timestamps use the statement clock so events written in one transaction keep their order.
alter table public.new_shop_request_events alter column created_at set default clock_timestamp();
