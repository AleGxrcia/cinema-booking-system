using CinemaBookingSystem.Shared.Domain.Common;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.ValueObjects;

public sealed record SeatLocation
{
    private const int MinRow = 1;
    private const int MaxRow = 26; // A-Z
    private const int MinNumber = 1;
    private const int MaxNumber = 100;

    public int Row { get; }
    public int Number { get; }

    public char RowLetter => (char)('A' + Row - 1);
    public string SeatCode => $"{RowLetter}{Number}";

    private SeatLocation(int row, int number)
    {
        Row = row;
        Number = number;
    }

    public static Result<SeatLocation> Create(int row, int number)
    {
        if (row < MinRow || row > MaxRow)
            return Error.Validation(
                "SeatLocation.Row.Invalid", $"Row must be between {MinRow} and {MaxRow}");

        if (number < MinNumber || number > MaxNumber)
            return Error.Validation(
                "SeatLocation.Number.Invalid", $"Seat number must be between {MinNumber} and {MaxNumber}");

        return new SeatLocation(row, number);
    }

    public static Result<SeatLocation> CreateFromCode(string seatCode)
    {
        if (string.IsNullOrWhiteSpace(seatCode) || seatCode.Length < 2)
            return Error.Validation("SeatLocation.Code.Invalid", "Invalid seat code format.");

        seatCode = seatCode.Trim().ToUpperInvariant();

        char rowChar = seatCode[0];
        string numberPart = seatCode[1..];

        if (rowChar < 'A' || rowChar > 'Z')
            return Error.Validation("SeatLocation.Code.InvalidRow", "Row must be A-Z.");

        if (!int.TryParse(numberPart, out int number))
            return Error.Validation("SeatLocation.Code.InvalidNumber", "Seat number must be numeric.");

        int row = rowChar - 'A' + 1;
        return Create(row, number);
    }

    public override string ToString() => SeatCode;
}
