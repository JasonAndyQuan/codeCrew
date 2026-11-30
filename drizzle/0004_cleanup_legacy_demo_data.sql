-- Remove records seeded by the original demo build. Real parties always have
-- an owning user, so this leaves all user-created production data untouched.
DELETE FROM activities
WHERE member_id IN (
  SELECT members.id
  FROM members
  INNER JOIN parties ON parties.id = members.party_id
  WHERE parties.owner_user_id IS NULL
);
--> statement-breakpoint
DELETE FROM members
WHERE party_id IN (
  SELECT id
  FROM parties
  WHERE owner_user_id IS NULL
);
--> statement-breakpoint
DELETE FROM parties
WHERE owner_user_id IS NULL;
