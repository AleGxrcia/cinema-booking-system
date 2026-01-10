using CinemaBookingSystem.Shared.Domain.Common;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.ValueObjects;

public sealed record TimeSlot
{
    private const int MinimumDurationMinutes = 30;
    private const int MaximumDurationMinutes = 300;

    public DateTime StartTime { get; }
    public DateTime EndTime { get; }
    public TimeSpan Duration { get; }
    public int DurationMinutes { get; }

    private TimeSlot(DateTime startTime, DateTime endTime)
    {
        StartTime = startTime;
        EndTime = endTime;
        Duration = endTime - startTime;
        DurationMinutes = (int)Duration.TotalMinutes;
    }

    public static Result<TimeSlot> Create(DateTime startTime, DateTime endTime, DateTime? currentTime = null)
    {
        var now = currentTime ?? DateTime.UtcNow;
        
        if (startTime <= now)
            return Error.Validation(
                "TimeSlot.StartTime.InPast",
                "Time slot must start in the future");

        if (endTime <= startTime)
            return Error.Validation(
                "TimeSlot.EndTime.Invalid",
                "End time must be after start time");

        var duration = (int)(endTime - startTime).TotalMinutes;

        if (duration < MinimumDurationMinutes)
            return Error.Validation(
                "TimeSlot.Duration.TooShort",
                $"Time slot must be at least {MinimumDurationMinutes} minutes");

        if (duration > MaximumDurationMinutes)
            return Error.Validation(
                "TimeSlot.Duration.TooLong",
                $"Time slot cannot exceed {MaximumDurationMinutes} minutes");

        return new TimeSlot(startTime, endTime);
    }

    public static Result<TimeSlot> CreateFromDuration(DateTime startTime, TimeSpan duration, DateTime? currentTime = null)
    {
        return Create(startTime, startTime.Add(duration), currentTime);
    }

    public bool OverlapsWith(TimeSlot other)
    {
        return StartTime < other.EndTime && EndTime > other.StartTime;
    }

    public bool HasBufferTimeWith(TimeSlot next, TimeSpan requiredBuffer)
    {
        return next.StartTime >= EndTime.Add(requiredBuffer);
    }

    public override string ToString() =>
        $"{StartTime:yyyy-MM-dd HH:mm} - {EndTime:HH:mm} ({DurationMinutes} min)";
}
