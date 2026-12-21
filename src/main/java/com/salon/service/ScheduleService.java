package com.salon.service;

import com.salon.dto.response.HourSlotResponse;
import com.salon.entity.*;
import com.salon.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ScheduleService {

    private final EmployeeScheduleRepository scheduleRepo;
    private final TimeBlockRepository timeBlockRepo;
    private final AppointmentRepository appointmentRepo;
    private final EmployeeRepository employeeRepo;
    private final SalonServiceRepository serviceRepo;
    private final EmployeeWorkDayRepository workDayRepo;

    /**
     * Получить расписание сотрудника (все 7 дней).
     */
    public List<EmployeeSchedule> getSchedule(Long employeeId) {
        return scheduleRepo.findAllByEmployeeId(employeeId);
    }

    /**
     * Сохранить расписание сотрудника.
     * Принимает список { dayOfWeek, working, workStart, workEnd }.
     */
    @Transactional
    public List<EmployeeSchedule> saveSchedule(Long employeeId, List<Map<String, Object>> days) {
        Employee employee = employeeRepo.findById(employeeId)
            .orElseThrow(() -> new RuntimeException("Сотрудник не найден"));

        List<EmployeeSchedule> result = new ArrayList<>();
        for (Map<String, Object> d : days) {
            DayOfWeek dow = DayOfWeek.valueOf((String) d.get("dayOfWeek"));
            boolean working = Boolean.TRUE.equals(d.get("working"));

            EmployeeSchedule sch = scheduleRepo
                .findByEmployeeIdAndDayOfWeek(employeeId, dow)
                .orElseGet(() -> EmployeeSchedule.builder().employee(employee).dayOfWeek(dow).build());

            sch.setWorking(working);
            sch.setBranch(working ? branchFor(employee, d.get("branchId")) : null);
            if (working && d.get("workStart") != null) {
                sch.setWorkStart(LocalTime.parse((String) d.get("workStart")));
                sch.setWorkEnd(LocalTime.parse((String) d.get("workEnd")));
            } else {
                sch.setWorkStart(null);
                sch.setWorkEnd(null);
            }
            result.add(scheduleRepo.save(sch));
        }
        return result;
    }

    /** Часы работы по датам (все сотрудники) за период — для календаря */
    @Transactional(readOnly = true)
    public List<EmployeeWorkDay> getWorkDays(LocalDate from, LocalDate to, java.util.Set<Long> scope) {
        return workDayRepo.findAllByWorkDateBetween(from, to).stream()
            .filter(d -> scope == null || d.getBranch() == null || scope.contains(d.getBranch().getId()))
            .toList();
    }

    /**
     * Филиал для рабочего дня. Не указан — единственный филиал мастера (или null, если их несколько:
     * тогда день считается рабочим в любом его филиале). Указан — мастер должен в нём работать.
     */
    private com.salon.entity.Branch branchFor(Employee employee, Object branchIdRaw) {
        if (branchIdRaw == null || branchIdRaw.toString().isBlank()) {
            return employee.getBranches().size() == 1 ? employee.getBranches().iterator().next() : null;
        }
        Long branchId = Long.valueOf(branchIdRaw.toString());
        return employee.getBranches().stream().filter(b -> b.getId().equals(branchId)).findFirst()
            .orElseThrow(() -> new RuntimeException("Мастер не работает в этом филиале — сначала добавьте его в филиал"));
    }

    /**
     * Задать часы работы сотрудника на дату. working=false — выходной.
     */
    @Transactional
    public EmployeeWorkDay saveWorkDay(Long employeeId, LocalDate date, boolean working, LocalTime start, LocalTime end, Long branchId) {
        Employee employee = employeeRepo.findById(employeeId)
            .orElseThrow(() -> new RuntimeException("Сотрудник не найден"));
        if (working && (start == null || end == null || !start.isBefore(end))) {
            throw new RuntimeException("Начало работы должно быть раньше конца");
        }

        EmployeeWorkDay day = workDayRepo.findByEmployee_IdAndWorkDate(employeeId, date)
            .orElseGet(() -> EmployeeWorkDay.builder().employee(employee).workDate(date).build());
        day.setWorking(working);
        day.setBranch(working ? branchFor(employee, branchId) : null);
        day.setWorkStart(working ? start : null);
        day.setWorkEnd(working ? end : null);
        return workDayRepo.save(day);
    }

    /** Убрать часы на дату — день снова идёт по недельному расписанию */
    @Transactional
    public void removeWorkDay(Long employeeId, LocalDate date) {
        workDayRepo.findByEmployee_IdAndWorkDate(employeeId, date).ifPresent(workDayRepo::delete);
    }

    /**
     * Добавить блокировку времени.
     */
    @Transactional
    public TimeBlock addBlock(Long employeeId, LocalDate date, LocalTime start, LocalTime end, String reason) {
        Employee employee = employeeRepo.findById(employeeId)
            .orElseThrow(() -> new RuntimeException("Сотрудник не найден"));

        return timeBlockRepo.save(TimeBlock.builder()
            .employee(employee)
            .blockDate(date)
            .startTime(start)
            .endTime(end)
            .reason(reason)
            .build());
    }

    /** Чья блокировка — чтобы руководитель не удалил перерыв мастера из другого филиала */
    @Transactional(readOnly = true)
    public Long blockEmployeeId(Long blockId) {
        return timeBlockRepo.findById(blockId)
            .map(b -> b.getEmployee() != null ? b.getEmployee().getId() : null)
            .orElseThrow(() -> new RuntimeException("Блокировка не найдена"));
    }

    /**
     * Удалить блокировку.
     */
    @Transactional
    public void removeBlock(Long blockId) {
        timeBlockRepo.deleteById(blockId);
    }

    /**
     * Получить свободные слоты для записи.
     * employeeId — сотрудник, serviceId — услуга (нужна длительность), date — дата.
     */
    @Transactional(readOnly = true)
    public List<String> getAvailableSlots(Long employeeId, Long serviceId, LocalDate date, Long branchId) {
        // 1. Рабочие часы на эту дату (в выбранном филиале)
        LocalTime[] hours = workingHours(employeeId, date, branchId);
        if (hours == null) {
            return List.of(); // выходной
        }

        // 2. Длительность услуги
        SalonService service = serviceRepo.findById(serviceId)
            .orElseThrow(() -> new RuntimeException("Услуга не найдена"));
        int duration = service.getDurationMinutes();

        // 3. Существующие записи на этот день
        LocalDateTime dayStart = date.atStartOfDay();
        LocalDateTime dayEnd = date.plusDays(1).atStartOfDay();
        List<Appointment> dayAppointments = appointmentRepo.findUpcoming(dayStart, dayEnd).stream()
            .filter(a -> a.getEmployee().getId().equals(employeeId))
            .toList();

        // 4. Блокировки на этот день
        List<TimeBlock> blocks = timeBlockRepo.findAllByEmployeeIdAndBlockDate(employeeId, date);
        boolean fullDayBlocked = blocks.stream().anyMatch(b -> b.getStartTime() == null);
        if (fullDayBlocked) return List.of();

        // 5. Генерируем слоты с шагом 30 минут
        List<String> available = new ArrayList<>();
        LocalTime cursor = hours[0];
        LocalTime workEnd = hours[1];

        while (!cursor.plusMinutes(duration).isAfter(workEnd)) {
            LocalDateTime slotStart = date.atTime(cursor);
            LocalDateTime slotEnd = slotStart.plusMinutes(duration);

            boolean appointmentConflict = dayAppointments.stream().anyMatch(a ->
                a.getStartTime().isBefore(slotEnd) && a.getEndTime().isAfter(slotStart));

            boolean blockConflict = blocks.stream()
                .filter(b -> b.getStartTime() != null)
                .anyMatch(b -> {
                    LocalDateTime bStart = date.atTime(b.getStartTime());
                    LocalDateTime bEnd = date.atTime(b.getEndTime());
                    return bStart.isBefore(slotEnd) && bEnd.isAfter(slotStart);
                });

            boolean inPast = slotStart.isBefore(LocalDateTime.now());

            if (!appointmentConflict && !blockConflict && !inPast) {
                available.add(cursor.toString()); // "09:00", "09:30", ...
            }
            cursor = cursor.plusMinutes(30);
        }
        return available;
    }

    /**
     * Часовые окошки мастера на дату: свободные, занятые, недоступные и прошедшие.
     * staffView — показывать имя клиента и услугу в занятых окошках.
     */
    @Transactional(readOnly = true)
    public List<HourSlotResponse> getHourlySlots(Long employeeId, LocalDate date, boolean staffView, Long branchId) {
        LocalTime[] hours = workingHours(employeeId, date, branchId);
        if (hours == null) return List.of();

        List<TimeBlock> blocks = timeBlockRepo.findAllByEmployeeIdAndBlockDate(employeeId, date);
        List<Appointment> dayAppointments = appointmentRepo
            .findAllInRange(date.atStartOfDay(), date.plusDays(1).atStartOfDay()).stream()
            .filter(a -> a.getEmployee().getId().equals(employeeId))
            .filter(a -> a.getStatus() != AppointmentStatus.CANCELLED)
            .toList();

        List<HourSlotResponse> slots = new ArrayList<>();
        LocalDateTime dayEnd = date.atTime(hours[1]);
        for (LocalDateTime start = date.atTime(hours[0]); !start.plusHours(1).isAfter(dayEnd); start = start.plusHours(1)) {
            LocalDateTime end = start.plusHours(1);
            HourSlotResponse.HourSlotResponseBuilder slot = HourSlotResponse.builder().time(start.toLocalTime().toString());

            LocalDateTime slotStart = start;
            Appointment busy = dayAppointments.stream()
                .filter(a -> a.getStartTime().isBefore(end) && a.getEndTime().isAfter(slotStart))
                .findFirst().orElse(null);

            if (busy != null) {
                slot.status("BUSY").appointmentId(staffView ? busy.getId() : null);
                if (staffView) {
                    slot.clientName(busy.getClient().getName()).serviceName(busy.getService().getName());
                }
            } else if (isBlocked(blocks, date, start, end)) {
                slot.status("BLOCKED");
            } else if (start.isBefore(LocalDateTime.now())) {
                slot.status("PAST");
            } else {
                slot.status("FREE");
            }
            slots.add(slot.build());
        }
        return slots;
    }

    /**
     * Проверить, что запись укладывается в рабочее время мастера, не попадает
     * на блокировку и не начинается в прошлом. Бросает RuntimeException с понятным текстом.
     */
    public void assertBookable(Long employeeId, LocalDateTime start, LocalDateTime end, Long branchId) {
        if (start.isBefore(LocalDateTime.now())) {
            throw new RuntimeException("Нельзя записаться на прошедшее время");
        }
        if (start.getMinute() != 0 || start.getSecond() != 0) {
            throw new RuntimeException("Запись возможна только на начало часа");
        }
        LocalDate date = start.toLocalDate();
        LocalTime[] hours = workingHours(employeeId, date, branchId);
        if (hours == null) {
            throw new RuntimeException(branchId != null && workingHours(employeeId, date, null) != null
                ? "В этот день мастер работает в другом филиале"
                : "У мастера выходной в этот день");
        }
        if (start.toLocalTime().isBefore(hours[0]) || !end.toLocalDate().equals(date) || end.toLocalTime().isAfter(hours[1])) {
            throw new RuntimeException("Время вне рабочих часов мастера (" + hours[0] + "–" + hours[1] + ")");
        }
        if (isBlocked(timeBlockRepo.findAllByEmployeeIdAndBlockDate(employeeId, date), date, start, end)) {
            throw new RuntimeException("Мастер недоступен в это время");
        }
    }

    /**
     * Рабочие часы мастера на дату: [начало, конец] или null, если выходной.
     * Порядок: график на конкретную дату → недельное расписание → иначе выходной.
     */
    private LocalTime[] workingHours(Long employeeId, LocalDate date, Long branchId) {
        EmployeeWorkDay day = workDayRepo.findByEmployee_IdAndWorkDate(employeeId, date).orElse(null);
        if (day != null) {
            if (!day.isWorking() || day.getWorkStart() == null || day.getWorkEnd() == null) return null;
            if (!worksInBranch(employeeId, day.getBranch(), branchId)) return null;
            return new LocalTime[]{day.getWorkStart(), day.getWorkEnd()};
        }
        EmployeeSchedule sch = scheduleRepo.findByEmployeeIdAndDayOfWeek(employeeId, date.getDayOfWeek()).orElse(null);
        // Руководитель не задал часы — мастер в этот день не принимает, слотов нет
        if (sch == null) return null;
        if (!sch.isWorking() || sch.getWorkStart() == null || sch.getWorkEnd() == null) return null;
        if (!worksInBranch(employeeId, sch.getBranch(), branchId)) return null;
        return new LocalTime[]{sch.getWorkStart(), sch.getWorkEnd()};
    }

    /**
     * Работает ли мастер в этот день в нужном филиале.
     * branchId == null — филиал не важен. У дня филиал не указан — подходит любой филиал мастера
     * (и любой вообще, если мастер ещё ни к одному не привязан — как было до филиалов).
     */
    private boolean worksInBranch(Long employeeId, com.salon.entity.Branch dayBranch, Long branchId) {
        if (branchId == null) return true;
        if (dayBranch != null) return dayBranch.getId().equals(branchId);
        Employee e = employeeRepo.findById(employeeId).orElse(null);
        if (e == null) return false;
        return e.getBranches().isEmpty() || e.getBranches().stream().anyMatch(b -> b.getId().equals(branchId));
    }

    private boolean isBlocked(List<TimeBlock> blocks, LocalDate date, LocalDateTime start, LocalDateTime end) {
        return blocks.stream().anyMatch(b -> b.getStartTime() == null
            || (date.atTime(b.getStartTime()).isBefore(end) && date.atTime(b.getEndTime()).isAfter(start)));
    }
}
