using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Shared.Domain.Events;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Events;

public sealed class SeatSoldEvent(
    Guid showtimeId,
    Guid seatId,
    string seatCode,
    SeatType seatType,
    decimal priceAmount,
    string priceCurrency,
    int remainingSoldSeats,
    int remainingAvailableSeats) : DomainEventBase
{
    public Guid ShowtimeId { get; init; } = showtimeId;
    public Guid SeatId { get; init; } = seatId;
    public string SeatCode { get; init; } = seatCode;
    public SeatType SeatType { get; init; } = seatType;
    public decimal PriceAmount { get; init; } = priceAmount;
    public string PriceCurrency { get; init; } = priceCurrency;
    public int RemainingAvailableSeats { get; init; } = remainingAvailableSeats;
    public int TotalSoldSeats { get; init; } = remainingSoldSeats;
}
