using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Modules.Showtimes.Domain.Repositories;
using CinemaBookingSystem.Modules.Showtimes.Domain.ValueObjects;
using CinemaBookingSystem.Shared.Domain.Common;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Services;

public sealed class ShowtimeSchedulingService : IShowtimeSchedulingService
{
    private readonly IShowtimeRepository _showtimeRepository;

    public ShowtimeSchedulingService(IShowtimeRepository showtimeRepository)
    {
        _showtimeRepository = showtimeRepository;
    }

    public async Task<Result> ValidateNoOverlapAsync(
        Guid auditoriumId,
        TimeSlot proposedTimeSlot,
        TimeSpan requiredBuffer,
        Guid? excludeShowtimeId = null,
        CancellationToken cancellationToken = default)
    {
        // Obtener showtimes en la misma sala en un rango temporal amplio
        // (6 horas antes y después para cubrir películas largas + buffer)
        var existingShowtimes = await _showtimeRepository
            .GetByAuditoriumAndTimeRangeAsync(
                auditoriumId,
                proposedTimeSlot.StartTime.AddHours(-6),
                proposedTimeSlot.EndTime.AddHours(6),
                cancellationToken);

        foreach (var existing in existingShowtimes)
        {
            // Ignorar el showtime que estamos actualizando (si aplica)
            if (excludeShowtimeId.HasValue && existing.Id == excludeShowtimeId.Value)
                continue;

            // Ignorar funciones canceladas
            if (existing.Status == ShowtimeStatus.Cancelled)
                continue;

            // Validar solapamiento directo
            if (existing.TimeSlot.OverlapsWith(proposedTimeSlot))
                return Error.Conflict(
                    "Showtime.TimeSlotOverlap",
                    $"Showtime overlaps with existing showtime starting at {existing.TimeSlot.StartTime:yyyy-MM-dd HH:mm}");

            // Validar buffer time si el existing termina antes del propuesto
            if (existing.TimeSlot.EndTime <= proposedTimeSlot.StartTime)
            {
                if (!existing.TimeSlot.HasBufferTimeWith(proposedTimeSlot, requiredBuffer))
                    return Error.Conflict(
                        "Showtime.InsufficientBufferBefore",
                        $"Insufficient buffer time before showtime. Required: {requiredBuffer.TotalMinutes} minutes after previous showtime ending at {existing.TimeSlot.EndTime:HH:mm}");
            }

            // Validar buffer time si el propuesto termina antes del existing
            if (proposedTimeSlot.EndTime <= existing.TimeSlot.StartTime)
            {
                if (!proposedTimeSlot.HasBufferTimeWith(existing.TimeSlot, requiredBuffer))
                    return Error.Conflict(
                        "Showtime.InsufficientBufferAfter",
                        $"Insufficient buffer time after showtime. Required: {requiredBuffer.TotalMinutes} minutes before next showtime starting at {existing.TimeSlot.StartTime:HH:mm}");
            }
        }

        return Result.Success();
    }
}

