-- The new chat pages: "Nýtt spjall" in the menu on /chat, links to the new pages
-- instead of the old web, and the right name for the category of Ölrýnir.
--
-- Run against HressOrg AFTER deploying the chat pages: before that, the menu item
-- leads to a page that doesn't exist. Safe to run more than once. Run it one step
-- at a time, top to bottom.

------------------------------------------------------------------------------
-- Step 1: look before changing anything.
--
-- a) The menu items that lead to the chat. Expect exactly one with ParentId set
--    and NavigateUrl ~/chat: the menu on /chat is the items below that one. If
--    there are none, or more than one, stop: step 2 changes nothing then.
-- b) The items below it. Step 2 marks those that lead to the old chat pages
--    (~/chat/...) as deleted, e.g. the old page for creating a chat. If there is
--    one that should stay, take it out of step 2 first.
-- c) The categories. Expect one named Ölrýni (or Ölrýnir, if this has been run).
------------------------------------------------------------------------------
SELECT c.Id, c.ParentId, c.Name, c.Description, c.NavigateUrl, c.IsPublic, c.IsLegacy, c.Sort
FROM dbo.adm_Component c
JOIN dbo.gen_Type t ON t.Id = c.TypeId
WHERE t.Shortcode = 'MENU' AND c.NavigateUrl LIKE '~/chat%' AND c.Deleted IS NULL
ORDER BY c.NavigateUrl;

SELECT item.Id, item.Name, item.Description, item.NavigateUrl, item.IsPublic, item.IsLegacy, item.Sort
FROM dbo.adm_Component item
JOIN dbo.gen_Type t ON t.Id = item.TypeId AND t.Shortcode = 'MENU'
JOIN dbo.adm_Component menu ON menu.Id = item.ParentId AND menu.TypeId = item.TypeId
WHERE menu.NavigateUrl = '~/chat' AND menu.ParentId IS NOT NULL AND menu.Deleted IS NULL AND item.Deleted IS NULL
ORDER BY item.Sort;

SELECT Id, Name, IsPublic FROM dbo.adm_Component WHERE TypeId = 10 AND ParentId IS NULL AND Deleted IS NULL ORDER BY Name;
GO

------------------------------------------------------------------------------
-- Step 2: change the menu and the name of the category.
------------------------------------------------------------------------------
SET XACT_ABORT ON;
BEGIN TRANSACTION;

DECLARE @menuType int = (SELECT Id FROM dbo.gen_Type WHERE Shortcode = 'MENU');
DECLARE @menus int, @menuId int;

SELECT @menus = COUNT(*), @menuId = MIN(Id)
FROM dbo.adm_Component
WHERE TypeId = @menuType AND NavigateUrl = '~/chat' AND ParentId IS NOT NULL AND Deleted IS NULL;

IF @menus <> 1
    THROW 50000, 'Expected exactly one menu item for ~/chat. Nothing was changed.', 1;

-- Otherwise the link in the site's navigation opens the old web.
UPDATE dbo.adm_Component
SET IsLegacy = 0, Updated = GETDATE(), UpdatedBy = 1
WHERE Id = @menuId AND IsLegacy = 1;

UPDATE dbo.adm_Component
SET Deleted = GETDATE(), DeletedBy = 1
WHERE ParentId = @menuId AND TypeId = @menuType AND NavigateUrl LIKE '~/chat/%' AND NavigateUrl <> '~/chat/new' AND Deleted IS NULL;

IF NOT EXISTS (SELECT 1 FROM dbo.adm_Component WHERE ParentId = @menuId AND TypeId = @menuType AND NavigateUrl = '~/chat/new' AND Deleted IS NULL)
    INSERT INTO dbo.adm_Component (TypeId, GroupType, IsPublic, IsLegacy, Name, Description, NavigateUrl, Sort, Hits, ParentId, InsertedBy, Inserted)
    SELECT @menuType, GroupType, 0, 0, N'Nýtt spjall', N'Stofna nýtt spjall', '~/chat/new', 1, 0, @menuId, 1, GETDATE()
    FROM dbo.adm_Component
    WHERE Id = @menuId;

UPDATE dbo.adm_Component
SET Name = N'Ölrýnir', Updated = GETDATE(), UpdatedBy = 1
WHERE TypeId = 10 AND ParentId IS NULL AND Name = N'Ölrýni' AND Deleted IS NULL;

COMMIT TRANSACTION;
GO

------------------------------------------------------------------------------
-- Step 3: check the result. Expect the menu item with IsLegacy 0, "Nýtt spjall"
-- below it, and the category Ölrýnir.
------------------------------------------------------------------------------
SELECT c.Id, c.ParentId, c.Name, c.NavigateUrl, c.IsPublic, c.IsLegacy, c.Sort, c.Deleted
FROM dbo.adm_Component c
JOIN dbo.gen_Type t ON t.Id = c.TypeId
WHERE t.Shortcode = 'MENU' AND c.NavigateUrl LIKE '~/chat%'
ORDER BY c.NavigateUrl;

SELECT Id, Name FROM dbo.adm_Component WHERE TypeId = 10 AND ParentId IS NULL AND Name LIKE N'Ölrýni%' AND Deleted IS NULL;
GO

------------------------------------------------------------------------------
-- Rollback, with the Ids from step 1 and 3.
--   UPDATE dbo.adm_Component SET IsLegacy = 1 WHERE Id = <the menu item, if it was 1>;
--   UPDATE dbo.adm_Component SET Deleted = NULL, DeletedBy = NULL WHERE Id IN (<the items that were deleted>);
--   UPDATE dbo.adm_Component SET Deleted = GETDATE(), DeletedBy = 1 WHERE Id = <Nýtt spjall>;
--   UPDATE dbo.adm_Component SET Name = N'Ölrýni' WHERE Id = <the category>;
------------------------------------------------------------------------------
