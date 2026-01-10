using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Modules.Showtimes.Domain.Errors;
using CinemaBookingSystem.Shared.Domain.Common;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Extensions;

public static class ShowtimeStatusExtensions
{
    public static Result ValidateTransition(this ShowtimeStatus current, ShowtimeStatus target)
    {
        if (!current.CanTransitionTo(target))
        {
            return Error.Conflict(
                "Showtime.InvalidStatusTransition",
                $"Cannot transition from '{current}' to '{target}'");
        }

        return Result.Success();
    }

    public static bool CanTransitionTo(this ShowtimeStatus current, ShowtimeStatus target)
    {
        return (current, target) switch
        {
            (ShowtimeStatus.Scheduled, ShowtimeStatus.InProgress) => true,
            (ShowtimeStatus.Scheduled, ShowtimeStatus.Cancelled) => true,
            (ShowtimeStatus.InProgress, ShowtimeStatus.Finished) => true,
            (ShowtimeStatus.InProgress, ShowtimeStatus.Cancelled) => true,
            _ => false
        };
    }

    public static bool AllowsCancellation(this ShowtimeStatus status)
    {
        return status is ShowtimeStatus.Scheduled or ShowtimeStatus.InProgress;
    }

    public static bool AllowsTicketSales(this ShowtimeStatus status)
    {
        return status == ShowtimeStatus.Scheduled;
    }

    public static bool AllowsPricingModification(this ShowtimeStatus status)
    {
        return status == ShowtimeStatus.Scheduled;
    }

    public static bool IsTerminal(this ShowtimeStatus status)
    {
        return status is ShowtimeStatus.Finished or ShowtimeStatus.Cancelled;
    }
}
