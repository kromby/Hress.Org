-- kromby/Hress.Org#836: connect an event to a Hardhead night or a dinner party.
-- Adds sch_Event.RepEventId, the night or party in rep_Event.
--
-- Run against HressOrg with a login that can alter tables, BEFORE deploying the
-- code that uses it. Safe to run more than once. Run it one step at a time, top
-- to bottom.

------------------------------------------------------------------------------
-- Step 1: look before changing anything.
--
-- a) The triggers on sch_Event. Expect none, or only sch_Event_Insert, which
--    names its columns and so isn't affected.
-- b) The key of rep_Event. Expect one row: Id, int.
-- c) The next Hardhead nights. Expect year_id to have a value on all of them.
-- d) The latest dinner parties. Expect only the parties, not their teams.
------------------------------------------------------------------------------
SELECT name, is_disabled FROM sys.triggers WHERE parent_id = OBJECT_ID('dbo.sch_Event');

SELECT c.name, ty.name AS type
FROM sys.indexes i
JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
JOIN sys.types ty ON ty.user_type_id = c.user_type_id
WHERE i.object_id = OBJECT_ID('dbo.rep_Event') AND i.is_primary_key = 1;

SELECT TOP 5 Id, Number, [Date], ParentId AS year_id
FROM dbo.rep_Event
WHERE TypeId = 49 AND ParentId IS NOT NULL
ORDER BY [Date] DESC;

SELECT TOP 5 Id, Number, [Date]
FROM dbo.rep_Event
WHERE TypeId = 56 AND ParentId IS NULL
ORDER BY [Date] DESC;
GO

------------------------------------------------------------------------------
-- Step 2: add the column with its foreign key.
-- Existing events get NULL, which means that they aren't connected to anything.
------------------------------------------------------------------------------
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF COL_LENGTH('dbo.sch_Event', 'RepEventId') IS NULL
    ALTER TABLE dbo.sch_Event ADD RepEventId int NULL;

IF OBJECT_ID('dbo.FK_sch_Event_rep_Event_Connected', 'F') IS NULL
    -- Run separately, so that it is compiled after the column has been added.
    EXEC sp_executesql N'ALTER TABLE dbo.sch_Event WITH CHECK
        ADD CONSTRAINT FK_sch_Event_rep_Event_Connected FOREIGN KEY (RepEventId) REFERENCES dbo.rep_Event (Id);';

COMMIT TRANSACTION;
GO

------------------------------------------------------------------------------
-- Step 3: check the result. Expect the column (is_nullable 1), the foreign key
-- (is_not_trusted 0) and connected_events 0.
------------------------------------------------------------------------------
SELECT c.name, ty.name AS type, c.is_nullable
FROM sys.columns c
JOIN sys.types ty ON ty.user_type_id = c.user_type_id
WHERE c.object_id = OBJECT_ID('dbo.sch_Event') AND c.name = 'RepEventId';

SELECT name, OBJECT_NAME(referenced_object_id) AS ref_table, is_not_trusted
FROM sys.foreign_keys
WHERE name = 'FK_sch_Event_rep_Event_Connected';

SELECT COUNT(*) AS connected_events FROM dbo.sch_Event WHERE RepEventId IS NOT NULL;
GO

------------------------------------------------------------------------------
-- Rollback. Deploy code that doesn't use the column first.
--   ALTER TABLE dbo.sch_Event DROP CONSTRAINT FK_sch_Event_rep_Event_Connected;
--   ALTER TABLE dbo.sch_Event DROP COLUMN RepEventId;
------------------------------------------------------------------------------
