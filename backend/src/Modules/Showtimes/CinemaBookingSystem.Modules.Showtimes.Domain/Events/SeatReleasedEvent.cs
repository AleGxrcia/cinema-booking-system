using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Shared.Domain.Events;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Events;

public sealed class SeatReleasedEvent(
    Guid showtimeId,
    Guid seatId,
    string seatCode,
    SeatType seatType,
    int remainingAvailableSeats) : DomainEventBase
{
    public Guid ShowtimeId { get; init; } = showtimeId;
    public Guid SeatId { get; init; } = seatId;
    public string SeatCode { get; init; } = seatCode;
    public SeatType SeatType { get; init; } = seatType;
    public int RemainingAvailableSeats { get; init; } = remainingAvailableSeats;
}
