using CinemaBookingSystem.Shared.Domain.Events;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Events;

public sealed class ShowtimeCancelledEvent(
    Guid showtimeId,
    string reason,
    DateTime cancelledAt) : DomainEventBase
{
    public Guid ShowtimeId { get; init; } = showtimeId;
    public string Reason { get; init; } = reason;
    public DateTime CancelledAt { get; init; } = cancelledAt;
}
