namespace Ez.Hress.Hardhead.Entities;

public class ElectionClosedException : InvalidOperationException
{
    public ElectionClosedException() : base("The election has ended.")
    {
    }
}
