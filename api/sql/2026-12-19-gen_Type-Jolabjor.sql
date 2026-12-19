-- kromby/BeerRater#47: a season type for the Christmas beer seasons.
-- Adds a "Jólabjór" row to gen_Type. The season page's sidebar heads the
-- winners of earlier seasons "{type name} ársins", so "Jólabjór ársins", and
-- compares the seasons that share the type.
--
-- Run against HressOrg. Safe to run more than once. gen_Type has no triggers.
-- Run it one step at a time, top to bottom.

------------------------------------------------------------------------------
-- Step 1: add the type.
-- GroupType 800 is unused; it groups the beer season types.
-- InsertedBy 1 is the same user as the other built-in types.
------------------------------------------------------------------------------
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF NOT EXISTS (SELECT 1 FROM dbo.gen_Type WHERE Shortcode = N'BEER_SEASON_XMAS')
    INSERT INTO dbo.gen_Type (Name, Description, ParentId, Shortcode, GroupType, Inserted, InsertedBy)
    VALUES (N'Jólabjór', N'Jólabjórstímabil í Ölrýni', NULL, N'BEER_SEASON_XMAS', 800, GETDATE(), 1);

COMMIT TRANSACTION;
GO

------------------------------------------------------------------------------
-- Step 2: read back its Id. Expect one row.
------------------------------------------------------------------------------
SELECT Id, Name, Shortcode, GroupType
FROM dbo.gen_Type
WHERE Shortcode = N'BEER_SEASON_XMAS' AND Deleted IS NULL;
GO

------------------------------------------------------------------------------
-- Step 3 (not SQL): point the current season at the type.
-- The seasons live in Azure Table Storage, table BeerSeasons,
-- PartitionKey "season", RowKey the season's ID. In Storage Explorer, add
-- (or set) the property TypeID, type Int32, to the Id from step 2.
-- GET api/beer/seasons/current then returns "typeName": "Jólabjór".
------------------------------------------------------------------------------
