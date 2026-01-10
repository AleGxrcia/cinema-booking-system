using CinemaBookingSystem.Modules.Showtimes.Domain.ValueObjects;
using CinemaBookingSystem.Shared.Domain.Common;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Services;

public interface IShowtimeSchedulingService
{
    Task<Result> ValidateNoOverlapAsync(
        Guid auditoriumId,
        TimeSlot proposedTimeSlot,
        TimeSpan requiredBuffer,
        Guid? excludeShowtimeId = null,
        CancellationToken cancellationToken = default);
}
