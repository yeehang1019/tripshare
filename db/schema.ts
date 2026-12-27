import {sqliteTable,text,integer,index,primaryKey} from 'drizzle-orm/sqlite-core';
export const trips=sqliteTable('trips',{id:text('id').primaryKey(),owner:text('owner').notNull(),ownerEmail:text('owner_email'),data:text('data').notNull(),revision:integer('revision').notNull().default(0),invite:text('invite').notNull(),mutationId:text('mutation_id')},t=>[index('trips_owner_email').on(t.ownerEmail)]);
export const members=sqliteTable('members',{id:text('id').primaryKey(),trip:text('trip').notNull(),user:text('user').notNull()});
export const grants=sqliteTable('grants',{id:text('id').primaryKey(),trip:text('trip').notNull(),email:text('email').notNull(),permissions:text('permissions').notNull(),person:text('person').notNull().default('')},t=>[index('grants_email').on(t.email),index('grants_trip').on(t.trip)]);
export const shares=sqliteTable('shares',{token:text('token').primaryKey(),trip:text('trip').notNull(),pin:text('pin').notNull().default(''),failures:integer('failures').notNull().default(0),lockedUntil:integer('locked_until').notNull().default(0)},t=>[index('shares_trip').on(t.trip)]);
export const sessions=sqliteTable('sessions',{token:text('token').primaryKey(),user:text('user').notNull(),email:text('email').notNull(),expiresAt:integer('expires_at').notNull()},t=>[index('sessions_expires_at').on(t.expiresAt)]);
export const appOwner=sqliteTable('app_owner',{id:text('id').primaryKey(),user:text('user').notNull(),email:text('email').notNull()});
export const userPreferences=sqliteTable('user_preferences',{
  user:text('user').primaryKey(),
  email:text('email').notNull(),
  palette:text('palette').notNull().default('neon'),
  mode:text('mode').notNull().default('light'),
  lightingExplicit:integer('lighting_explicit').notNull().default(0),
  motion:text('motion').notNull().default('smooth'),
  updatedAt:integer('updated_at').notNull(),
},t=>[index('user_preferences_email').on(t.email)]);
// sync_changes, sync_limits, sync_meta and payable_delivery belonged to the old Pocket Ledger sync. Nothing
// writes them any more; the definitions stay so no migration ever drops existing data.
export const syncChanges=sqliteTable('sync_changes',{
  seq:integer('seq').primaryKey({autoIncrement:true}),
  trip:text('trip').notNull(),
  kind:text('kind').notNull(),
  recordId:text('record_id').notNull(),
  members:text('members').notNull(),
  changedAt:text('changed_at').notNull(),
},t=>[index('sync_changes_trip_seq').on(t.trip,t.seq)]);
export const syncLimits=sqliteTable('sync_limits',{
  key:text('key').primaryKey(), count:integer('count').notNull(),
},t=>[]);

export const personalWorkspace=sqliteTable('personal_workspace',{email:text('email').primaryKey(),data:text('data').notNull(),revision:integer('revision').notNull().default(0)});
export const memberInvitations=sqliteTable('member_invitations',{token:text('token').primaryKey(),trip:text('trip').notNull(),person:text('person').notNull(),email:text('email').notNull(),expiresAt:integer('expires_at').notNull(),acceptedEmail:text('accepted_email')},t=>[index('member_invitations_trip').on(t.trip)]);
export const accountLinks=sqliteTable('account_links',{email:text('email').primaryKey(),identityKey:text('identity_key').notNull().unique()});
export const payoutCards=sqliteTable('payout_cards',{trip:text('trip').notNull(),person:text('person').notNull(),email:text('email').notNull(),data:text('data').notNull()},t=>[primaryKey({columns:[t.trip,t.person]})]);
export const tripPhotos=sqliteTable('trip_photos',{id:text('id').primaryKey(),trip:text('trip').notNull(),caption:text('caption').notNull(),mime:text('mime').notNull(),createdAt:text('created_at').notNull()},t=>[index('trip_photos_trip').on(t.trip)]);
export const tripDocuments=sqliteTable('trip_documents',{
 id:text('id').primaryKey(),trip:text('trip').notNull(),activity:text('activity').notNull().default(''),
 name:text('name').notNull(),mime:text('mime').notNull(),size:integer('size').notNull(),createdAt:text('created_at').notNull(),
},t=>[index('trip_documents_trip').on(t.trip)]);
export const planTemplates=sqliteTable('plan_templates',{
 email:text('email').notNull(),id:text('id').notNull(),name:text('name').notNull(),data:text('data').notNull(),revision:integer('revision').notNull().default(1),updatedAt:text('updated_at').notNull(),
},t=>[primaryKey({columns:[t.email,t.id]})]);
export const tripPrivatePreferences=sqliteTable('trip_private_preferences',{
 trip:text('trip').notNull().references(()=>trips.id,{onDelete:'cascade'}),email:text('email').notNull(),person:text('person').notNull(),data:text('data').notNull(),revision:integer('revision').notNull().default(1),updatedAt:text('updated_at').notNull(),
},t=>[primaryKey({columns:[t.trip,t.email]})]);
export const tripCheckpoints=sqliteTable('trip_checkpoints',{
 id:text('id').primaryKey(),trip:text('trip').notNull().references(()=>trips.id,{onDelete:'cascade'}),revision:integer('revision').notNull(),data:text('data').notNull(),checksum:text('checksum').notNull(),createdAt:text('created_at').notNull(),
},t=>[index('trip_checkpoints_trip_revision').on(t.trip,t.revision)]);

export const tripAuditArchive=sqliteTable('trip_audit_archive',{trip:text('trip').notNull(),id:text('id').notNull(),entry:text('entry').notNull()},t=>[primaryKey({columns:[t.trip,t.id]})]);
export const syncMeta=sqliteTable('sync_meta',{key:text('key').primaryKey(),value:integer('value').notNull().default(0)});
export const payableDelivery=sqliteTable('payable_delivery',{id:text('id').primaryKey(),revision:integer('revision').notNull().default(0),delivered:integer('delivered').notNull().default(0),attempts:integer('attempts').notNull().default(0),error:text('error').notNull().default(''),lease:text('lease').notNull().default(''),lockUntil:integer('lock_until').notNull().default(0),nextAttempt:integer('next_attempt').notNull().default(0)});

// Personal ledger ("Me"). Amounts are integer minor units. Every row is scoped by owner.
export const meTransactions=sqliteTable('me_transactions',{
  id:text('id').primaryKey(),owner:text('owner').notNull(),title:text('title').notNull(),amount:integer('amount').notNull(),currency:text('currency').notNull(),kind:text('kind').notNull(),category:text('category').notNull(),date:text('date').notNull(),note:text('note').notNull().default(''),ruleId:text('rule_id'),occurrence:text('occurrence'),deleted:integer('deleted').notNull().default(0),createdAt:text('created_at').notNull(),
},t=>[index('me_tx_owner_date').on(t.owner,t.date)]);
export const meRules=sqliteTable('me_rules',{
  id:text('id').primaryKey(),owner:text('owner').notNull(),title:text('title').notNull(),amount:integer('amount').notNull(),currency:text('currency').notNull(),kind:text('kind').notNull(),category:text('category').notNull(),start:text('start').notNull(),frequency:text('frequency').notNull(),monthDays:text('month_days').notNull().default(''),revision:integer('revision').notNull().default(0),mode:text('mode').notNull(),status:text('status').notNull().default('active'),processedThrough:text('processed_through').notNull().default(''),createdAt:text('created_at').notNull(),
},t=>[index('me_rule_owner').on(t.owner)]);
export const meOccurrences=sqliteTable('me_occurrences',{
  id:text('id').primaryKey(),owner:text('owner').notNull(),ruleId:text('rule_id').notNull(),due:text('due').notNull(),status:text('status').notNull(),title:text('title').notNull(),amount:integer('amount').notNull(),currency:text('currency').notNull(),kind:text('kind').notNull(),category:text('category').notNull(),
},t=>[index('me_occ_owner_due').on(t.owner,t.due)]);
export const meBudgets=sqliteTable('me_budgets',{
  owner:text('owner').notNull(),month:text('month').notNull(),currency:text('currency').notNull(),category:text('category').notNull(),amount:integer('amount').notNull(),
},t=>[primaryKey({columns:[t.owner,t.month,t.currency,t.category]})]);
