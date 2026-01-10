using CinemaBookingSystem.Modules.Showtimes.Domain.Entities;
using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Modules.Showtimes.Domain.ValueObjects;
using CinemaBookingSystem.Shared.Domain.Common;
using CinemaBookingSystem.Shared.Domain.ValueObjects;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Services;

public interface IShowtimeFactory
{
    Result<Showtime> CreateShowtime(
        Guid movieId,
        Auditorium auditorium,
        TimeSlot timeSlot,
        FormatType format,
        Money basePrice,
        CancellationToken cancellationToken = default);
}
