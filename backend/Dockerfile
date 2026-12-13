FROM maven:3.9-eclipse-temurin-17 AS build

WORKDIR /app

COPY pom.xml maven-settings.xml ./
RUN mvn -B --settings maven-settings.xml --strict-checksums dependency:go-offline

COPY src ./src
RUN mvn -B --settings maven-settings.xml --strict-checksums clean package -DskipTests


FROM eclipse-temurin:17-jre

WORKDIR /app

COPY --from=build /app/target/*.jar app.jar

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "app.jar"]
