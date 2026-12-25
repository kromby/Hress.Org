-- kromby/Hress.Org#836: a chat on each event.
-- Adds sch_Event.ChatThreadId, the event's chat thread in adm_Component, and a
-- chat category that the threads of events are created in.
--
-- Run against HressOrg with a login that can alter tables, BEFORE deploying the
-- code that uses it. Safe to run more than once. Run it one step at a time, top
-- to bottom.

------------------------------------------------------------------------------
-- Step 1: look before changing anything.
--
-- a) The triggers on sch_Event and adm_Component. Expect none. If there are
--    any, stop and check that they don't depend on the exact columns.
-- b) The chat categories there are now. The new one gets the same values as
--    the one for Olrynir (Beer Rater). Expect GroupType CONTENT.
-- c) The columns of adm_Component that must have a value. Expect only columns
--    with a default, or that step 2 fills in: Id, TypeId, GroupType, IsPublic,
--    Name, Hits, Inserted and InsertedBy.
------------------------------------------------------------------------------
SELECT OBJECT_NAME(parent_id) AS table_name, name, is_disabled
FROM sys.triggers
WHERE parent_id IN (OBJECT_ID('dbo.sch_Event'), OBJECT_ID('dbo.adm_Component'));

SELECT Id, Name, GroupType, IsPublic, Hits, Inserted, InsertedBy
FROM dbo.adm_Component
WHERE TypeId = 10 AND ParentId IS NULL AND Deleted IS NULL
ORDER BY Id;

SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, COLUMN_DEFAULT
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'adm_Component' AND IS_NULLABLE = 'NO'
ORDER BY ORDINAL_POSITION;
GO

------------------------------------------------------------------------------
-- Step 2: add the column with its foreign key, and the category.
-- Existing events get NULL, which means that nobody has written about them.
------------------------------------------------------------------------------
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF COL_LENGTH('dbo.sch_Event', 'ChatThreadId') IS NULL
    ALTER TABLE dbo.sch_Event ADD ChatThreadId int NULL;

IF OBJECT_ID('dbo.FK_sch_Event_adm_Component_ChatThread', 'F') IS NULL
    -- Run separately, so that it is compiled after the column has been added.
    EXEC sp_executesql N'ALTER TABLE dbo.sch_Event WITH CHECK
        ADD CONSTRAINT FK_sch_Event_adm_Component_ChatThread FOREIGN KEY (ChatThreadId) REFERENCES dbo.adm_Component (Id);';

IF NOT EXISTS (SELECT 1 FROM dbo.adm_Component WHERE TypeId = 10 AND ParentId IS NULL AND Name = N'Viðburðir' AND Deleted IS NULL)
    INSERT INTO dbo.adm_Component (TypeId, GroupType, IsPublic, Name, Hits, ParentId, InsertedBy, Inserted)
    VALUES (10, 'CONTENT', 0, N'Viðburðir', 0, NULL, 1, GETDATE());

COMMIT TRANSACTION;
GO

------------------------------------------------------------------------------
-- Step 3: check the result. Expect the column (is_nullable 1), the foreign key
-- (is_not_trusted 0), events_with_chat 0, and one category.
--
-- The category's Id is the value of the app setting
--     Ez.Hress.Events.ChatCategoryID
-- Add it to the Static Web App under Environment variables.
------------------------------------------------------------------------------
SELECT c.name, ty.name AS type, c.is_nullable
FROM sys.columns c
JOIN sys.types ty ON ty.user_type_id = c.user_type_id
WHERE c.object_id = OBJECT_ID('dbo.sch_Event') AND c.name = 'ChatThreadId';

SELECT name, OBJECT_NAME(referenced_object_id) AS ref_table, is_not_trusted
FROM sys.foreign_keys
WHERE name = 'FK_sch_Event_adm_Component_ChatThread';

SELECT COUNT(*) AS events_with_chat FROM dbo.sch_Event WHERE ChatThreadId IS NOT NULL;

SELECT Id AS ChatCategoryID, Name
FROM dbo.adm_Component
WHERE TypeId = 10 AND ParentId IS NULL AND Name = N'Viðburðir' AND Deleted IS NULL;
GO

------------------------------------------------------------------------------
-- Rollback. The messages stay in the database, but events lose track of them.
--   ALTER TABLE dbo.sch_Event DROP CONSTRAINT FK_sch_Event_adm_Component_ChatThread;
--   ALTER TABLE dbo.sch_Event DROP COLUMN ChatThreadId;
--   UPDATE dbo.adm_Component SET Deleted = GETDATE(), DeletedBy = 1
--       WHERE TypeId = 10 AND ParentId IS NULL AND Name = N'Viðburðir' AND Deleted IS NULL;
------------------------------------------------------------------------------
