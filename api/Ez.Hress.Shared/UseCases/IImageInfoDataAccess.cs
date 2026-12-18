using Ez.Hress.Shared.Entities;

namespace Ez.Hress.Shared.UseCases;

public interface IImageInfoDataAccess
{
    // The image, or null if it doesn't exist or is deleted.
    Task<ImageEntity?> GetImage(int id);

    // Whether the image exists and isn't deleted.
    Task<bool> ImageExistsAsync(int id);

    Task<int> Save(ImageEntity entity, int typeID, int height, int width);
}
