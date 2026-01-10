using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Modules.Showtimes.Domain.ValueObjects;
using CinemaBookingSystem.Shared.Domain.Abstractions;
using CinemaBookingSystem.Shared.Domain.Common;
using CinemaBookingSystem.Shared.Domain.ValueObjects;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Entities;

public sealed class ShowtimeSeat : Entity<Guid>
{
    public Guid ShowtimeId { get; private set; }
    public Guid AuditoriumSeatId { get; private set; }
    public SeatLocation Location { get; private set; } = default!;
    public SeatType Type { get; private set; }
    public SeatStatus Status { get; private set; }
    public Money BasePrice { get; private set; } = default!;
    public Money? AdjustedPrice { get; private set; }

    public Money Price => AdjustedPrice ?? BasePrice;

    private ShowtimeSeat() { }

    internal ShowtimeSeat(
        Guid id,
        Guid showtimeId,
        Guid auditoriumSeatId,
        SeatLocation location,
        SeatType type,
        Money price) : base(id)
    {
        if (showtimeId == Guid.Empty)
            throw new ArgumentException("Showtime ID cannot be empty", nameof(showtimeId));

        if (auditoriumSeatId == Guid.Empty)
            throw new ArgumentException("Auditorium seat ID cannot be empty", nameof(auditoriumSeatId));

        if (location is null)
            throw new ArgumentNullException(nameof(location));

        ShowtimeId = showtimeId;
        AuditoriumSeatId = auditoriumSeatId;
        Location = location;
        Type = type;
        Status = SeatStatus.Available;
        BasePrice = price;
        AdjustedPrice = null;
    }

    public Result UpdatePrice(Money newPrice)
    {
        if (Status == SeatStatus.Sold)
            return Error.Conflict("ShowtimeSeat.PriceImmutable",
                "Cannot change price of a sold seat");

        AdjustedPrice = newPrice;
        MarkAsUpdated();

        return Result.Success();
    }

    public Result ClearPriceAdjustment()
    {
        if (AdjustedPrice is null)
            return Result.Success();

        if (Status == SeatStatus.Sold)
            return Error.Conflict("ShowtimeSeat.PriceImmutable",
                "Cannot change price of a sold seat");

        AdjustedPrice = null;
        MarkAsUpdated();

        return Result.Success();
    }

    public Result Sell()
    {
        if (Status == SeatStatus.Sold)
            return Error.Conflict("ShowtimeSeat.AlreadySold",
                $"Seat {Location.SeatCode} is already sold");

        if (Status == SeatStatus.Blocked || Status == SeatStatus.Maintenance)
            return Error.Conflict("ShowtimeSeat.NotAvailable",
                $"Seat {Location.SeatCode} is not available for sale");

        Status = SeatStatus.Sold;
        MarkAsUpdated();

        return Result.Success();
    }

    public Result Release()
    {
        if (Status == SeatStatus.Sold)
            return Error.Conflict("ShowtimeSeat.AlreadySold",
                "Cannot release a sold seat");

        if (Status == SeatStatus.Available)
            return Result.Success();

        Status = SeatStatus.Available;
        MarkAsUpdated();

        return Result.Success();
    }

    public Result Block()
    {
        if (Status == SeatStatus.Sold)
            return Error.Conflict("ShowtimeSeat.AlreadySold",
                "Cannot block a sold seat");

        Status = SeatStatus.Blocked;
        MarkAsUpdated();

        return Result.Success();
    }

    public Result Unblock()
    {
        if (Status != SeatStatus.Blocked)
            return Error.Conflict("ShowtimeSeat.NotBlocked",
                "Seat is not blocked");

        Status = SeatStatus.Available;
        MarkAsUpdated();

        return Result.Success();
    }

    public bool HasPriceAdjustment() => AdjustedPrice is not null;

    public string GetDisplayName() => $"{Location.SeatCode} ({Type})";
}
