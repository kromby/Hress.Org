-- The new chat pages: "Stofna spjall" in the menu on /chat opens the new page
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
-- b) The items below it. Step 2 makes "Stofna spjall" open ~/chat/new,
--    unless that has been done already. "Spurðu Ingvar" and "Svara Ingvar" stay, and
--    still open the old site.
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
SET NavigateUrl = '~/chat/new', IsLegacy = 0, Updated = GETDATE(), UpdatedBy = 1
WHERE ParentId = @menuId AND TypeId = @menuType AND NavigateUrl = '~/chat/manage/createchat.aspx' AND Deleted IS NULL;

UPDATE dbo.adm_Component
SET Name = N'Ölrýnir', Updated = GETDATE(), UpdatedBy = 1
WHERE TypeId = 10 AND ParentId IS NULL AND Name = N'Ölrýni' AND Deleted IS NULL;

COMMIT TRANSACTION;
GO

------------------------------------------------------------------------------
-- Step 3: check the result. Expect the menu item with IsLegacy 0, "Stofna
-- spjall" with ~/chat/new and IsLegacy 0 and the two for Ingvar below it, and the
-- category Ölrýnir.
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
--   UPDATE dbo.adm_Component SET NavigateUrl = '~/Chat/Manage/CreateChat.aspx', IsLegacy = 1 WHERE Id = <Stofna spjall>;
--   UPDATE dbo.adm_Component SET Name = N'Ölrýni' WHERE Id = <the category>;
------------------------------------------------------------------------------
