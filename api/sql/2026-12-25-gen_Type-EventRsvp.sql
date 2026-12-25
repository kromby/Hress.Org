-- kromby/Hress.Org#836: the types for members' answers to events (RSVP).
-- An answer is a sch_User row that connects a member to an event, with one of
-- these types. sch_User already does this for quotes, with the type SCH_QTER
-- (who said it), so no new table or column is needed.
--
-- Run against HressOrg BEFORE deploying the code that uses it. Safe to run
-- more than once. Run it one step at a time, top to bottom.

------------------------------------------------------------------------------
-- Step 1: look before changing anything.
--
-- a) Expect one SCH_QTER row. The new types copy its ParentId and GroupType,
--    as the old web only reads user types from that group.
-- b) Expect no triggers on sch_User. If there are any, stop and check them.
-- c) Expect these columns that can't be NULL: Id, EventId, TypeId, UserId,
--    Inserted and InsertedBy. If there are others without a default, or a
--    Deleted column, stop: the code doesn't know about them.
-- d) Look for a unique index that would stop a member from having a row on
--    more than one event. Expect none.
------------------------------------------------------------------------------
SELECT Id, Name, ParentId, Shortcode, GroupType FROM dbo.gen_Type WHERE Shortcode = N'SCH_QTER' AND Deleted IS NULL;

SELECT name FROM sys.triggers WHERE parent_id = OBJECT_ID('dbo.sch_User');

SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'sch_User'
ORDER BY ORDINAL_POSITION;

SELECT i.name, i.is_unique, c.name AS column_name
FROM sys.indexes i
JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
WHERE i.object_id = OBJECT_ID('dbo.sch_User')
ORDER BY i.name, ic.key_ordinal;
GO

------------------------------------------------------------------------------
-- Step 2: add the types. InsertedBy 1 is the same user as the other built-in
-- types.
------------------------------------------------------------------------------
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF (SELECT COUNT(*) FROM dbo.gen_Type WHERE Shortcode = N'SCH_QTER' AND Deleted IS NULL) <> 1
BEGIN
    ;THROW 50000, 'Expected exactly one gen_Type with Shortcode SCH_QTER.', 1;
END

INSERT INTO dbo.gen_Type (Name, Description, ParentId, Shortcode, GroupType, Inserted, InsertedBy)
SELECT rsvp.Name, rsvp.Description, quoter.ParentId, rsvp.Shortcode, quoter.GroupType, GETDATE(), 1
FROM (VALUES
    (N'Mæti', N'Mætir á viðburð', N'SCH_RSVP_YES'),
    (N'Kannski', N'Mætir kannski á viðburð', N'SCH_RSVP_MAYBE'),
    (N'Kemst ekki', N'Kemst ekki á viðburð', N'SCH_RSVP_NO')
) rsvp (Name, Description, Shortcode)
JOIN dbo.gen_Type quoter ON quoter.Shortcode = N'SCH_QTER' AND quoter.Deleted IS NULL
WHERE NOT EXISTS (SELECT 1 FROM dbo.gen_Type existing WHERE existing.Shortcode = rsvp.Shortcode);

COMMIT TRANSACTION;
GO

------------------------------------------------------------------------------
-- Step 3: check the result. Expect three rows, with the same ParentId and
-- GroupType as SCH_QTER in step 1.
------------------------------------------------------------------------------
SELECT Id, Name, ParentId, Shortcode, GroupType
FROM dbo.gen_Type
WHERE Shortcode IN (N'SCH_RSVP_YES', N'SCH_RSVP_MAYBE', N'SCH_RSVP_NO') AND Deleted IS NULL;
GO

------------------------------------------------------------------------------
-- Rollback. This also deletes every answer.
--   DELETE FROM dbo.sch_User WHERE TypeId IN (SELECT Id FROM dbo.gen_Type
--       WHERE Shortcode IN (N'SCH_RSVP_YES', N'SCH_RSVP_MAYBE', N'SCH_RSVP_NO'));
--   DELETE FROM dbo.gen_Type
--       WHERE Shortcode IN (N'SCH_RSVP_YES', N'SCH_RSVP_MAYBE', N'SCH_RSVP_NO');
------------------------------------------------------------------------------
