using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Shared.Domain.Events;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Events;

public sealed class SeatPriceAdjustedEvent(
    Guid showtimeId,
    Guid seatId,
    string seatCode,
    SeatType seatType,
    decimal previousPriceAmount,
    decimal newPriceAmount,
    string currency) : DomainEventBase
{
    public Guid ShowtimeId { get; init; } = showtimeId;
    public Guid SeatId { get; init; } = seatId;
    public string SeatCode { get; init; } = seatCode;
    public SeatType SeatType { get; init; } = seatType;
    public decimal PreviousPriceAmount { get; init; } = previousPriceAmount;
    public decimal NewPriceAmount { get; init; } = newPriceAmount;
    public string Currency { get; init; } = currency;
}
