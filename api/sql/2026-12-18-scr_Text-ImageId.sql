-- kromby/BeerRater#42: let a chat message reference one photo.
-- Adds a nullable scr_Text.ImageId referencing gen_Image(Id).
--
-- Run against HressOrg with a login that can read trigger definitions and
-- alter tables (the app's login can do neither). Safe to run more than once.
--
-- Run it one step at a time, top to bottom.

------------------------------------------------------------------------------
-- Step 1: read the scr_Text trigger before changing the table.
--
-- scr_Text has one AFTER INSERT trigger, scr_Text_Insert. Look for anything
-- that depends on scr_Text's exact column list, such as
--     INSERT INTO <table> SELECT * FROM inserted
-- A new column would make that fail on the next insert, which would break
-- chat and news posting. If you find one, change it to name its columns
-- before going on to step 2.
------------------------------------------------------------------------------
EXEC sp_helptext 'dbo.scr_Text_Insert';
GO

------------------------------------------------------------------------------
-- Step 2: add the column and its foreign key.
-- Existing rows get NULL. Every insert in the code names its columns, and the
-- old web's NHibernate mapping (ContentText.hbm.xml) doesn't map the column,
-- so nothing else changes.
------------------------------------------------------------------------------
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF COL_LENGTH('dbo.scr_Text', 'ImageId') IS NULL
    ALTER TABLE dbo.scr_Text ADD ImageId int NULL;

IF OBJECT_ID('dbo.FK_scr_Text_gen_Image', 'F') IS NULL
    ALTER TABLE dbo.scr_Text WITH CHECK
        ADD CONSTRAINT FK_scr_Text_gen_Image FOREIGN KEY (ImageId) REFERENCES dbo.gen_Image (Id);

COMMIT TRANSACTION;
GO

------------------------------------------------------------------------------
-- Step 3: check the result.
-- Expect: ImageId | int | 1 (nullable), the foreign key, and rows_with_image 0.
------------------------------------------------------------------------------
SELECT c.name, ty.name AS type, c.is_nullable
FROM sys.columns c
JOIN sys.types ty ON ty.user_type_id = c.user_type_id
WHERE c.object_id = OBJECT_ID('dbo.scr_Text') AND c.name = 'ImageId';

SELECT name, OBJECT_NAME(referenced_object_id) AS ref_table, is_not_trusted
FROM sys.foreign_keys
WHERE name = 'FK_scr_Text_gen_Image';

SELECT COUNT(*) AS rows_with_image FROM dbo.scr_Text WHERE ImageId IS NOT NULL;
GO

------------------------------------------------------------------------------
-- Step 4: check that the trigger still works.
-- Inserts a chat-style row the way the API does, then rolls everything back,
-- including whatever the trigger wrote. Expect one Id and no error.
------------------------------------------------------------------------------
BEGIN TRANSACTION;

DECLARE @componentId int = (SELECT TOP 1 ComponentId FROM dbo.scr_Text WHERE TypeId = 36 ORDER BY Id DESC);
DECLARE @userId int = (SELECT TOP 1 InsertedBy FROM dbo.scr_Text WHERE TypeId = 36 ORDER BY Id DESC);
DECLARE @inserted TABLE (Id int);

INSERT INTO dbo.scr_Text (ComponentId, TypeId, TextValue, InsertedBy, Inserted)
OUTPUT INSERTED.Id INTO @inserted
VALUES (@componentId, 36, 'BeerRater#42 trigger check', @userId, GETDATE());

SELECT Id AS test_row_id FROM @inserted;

ROLLBACK TRANSACTION;
GO

------------------------------------------------------------------------------
-- Rollback (only if something above broke):
--   ALTER TABLE dbo.scr_Text DROP CONSTRAINT FK_scr_Text_gen_Image;
--   ALTER TABLE dbo.scr_Text DROP COLUMN ImageId;
------------------------------------------------------------------------------
